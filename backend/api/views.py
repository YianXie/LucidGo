import logging

import httpx
from django.conf import settings
from django.db.models import Count, Max
from rest_framework import status  # type: ignore
from rest_framework.generics import get_object_or_404  # type: ignore
from rest_framework.permissions import AllowAny  # type: ignore
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request  # type: ignore
from rest_framework.response import Response  # type: ignore
from rest_framework.throttling import ScopedRateThrottle  # type: ignore
from rest_framework.views import APIView  # type: ignore
from sgfmill import sgf  # type: ignore

from .models import AnalysisSession, Game
from .serializers import (AnalysisSessionCreateSerializer,
                          AnalysisSessionDetailSerializer,
                          GameCreateSerializer, GameDetailSerializer,
                          GameListSerializer)

logger = logging.getLogger(__name__)

# Header LucidTree checks against its LUCIDTREE_SERVICE_KEY to exempt this
# backend from its per-IP rate limit (all our users share one IP there).
SERVICE_KEY_HEADER = "X-LucidTree-Service-Key"

# LucidTree replies that are about the request itself, so the browser gets
# LucidTree's status and message. Anything else non-2xx is our problem: 502.
RELAYED_CLIENT_ERRORS = {400, 429}

# Reusable HTTP client to avoid connection overhead
_http_client = None


def get_http_client() -> httpx.Client:
    """Get or create a reusable HTTP client instance."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.Client(timeout=settings.API_TIMEOUT)
    return _http_client


def close_http_client() -> None:
    """Close the HTTP client if it exists (e.g. on process shutdown)."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        _http_client.close()
        _http_client = None


def forward_to_lucidtree(
    path: str, data: object = None, method: str = "POST"
) -> Response:
    """
    Send `data` to LucidTree (POST, or a GET with no body) and turn its
    reply into our response.

    A 400 (rejected input) or 429 (rate limited) is passed through with
    LucidTree's own message and Retry-After header, so the user can see
    what to change or how long to wait. Network errors, timeouts, LucidTree
    server errors and unreadable replies become a 502 or 504 with a generic
    message; the details go to the log, not to the browser.
    """
    headers = {}
    if settings.LUCIDTREE_SERVICE_KEY:
        headers[SERVICE_KEY_HEADER] = settings.LUCIDTREE_SERVICE_KEY
    try:
        client = get_http_client()
        url = f"{settings.API_ENDPOINT}{path}"
        if method == "GET":
            http_response = client.get(url, headers=headers)
        else:
            http_response = client.post(url, json=data, headers=headers)
    except httpx.TimeoutException:
        logger.warning("LucidTree timed out on %s", path)
        return Response(
            {"detail": "The analysis server took too long to respond."},
            status=status.HTTP_504_GATEWAY_TIMEOUT,
        )
    except httpx.HTTPError:
        logger.exception("Could not reach LucidTree for %s", path)
        return Response(
            {"detail": "Could not reach the analysis server."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    if http_response.status_code in RELAYED_CLIENT_ERRORS:
        try:
            body = http_response.json()
        except ValueError:
            body = {
                "detail": "The analysis server rejected the request "
                f"({http_response.status_code})."
            }
        response = Response(body, status=http_response.status_code)
        retry_after = http_response.headers.get("Retry-After")
        if retry_after is not None:
            response["Retry-After"] = retry_after
        return response

    if not http_response.is_success:
        logger.error(
            "LucidTree returned HTTP %s for %s", http_response.status_code, path
        )
        return Response(
            {"detail": "The analysis server failed to process the request."},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    try:
        payload = http_response.json()
    except ValueError:
        logger.error("LucidTree returned a non-JSON reply for %s", path)
        return Response(
            {"detail": "The analysis server returned an invalid response."},
            status=status.HTTP_502_BAD_GATEWAY,
        )
    return Response(payload, status=status.HTTP_200_OK)


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response(
            {"message": "OK"},
            status=status.HTTP_200_OK,
        )


class ModelsView(APIView):
    """The model versions LucidTree can analyze with (for the settings picker)."""

    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return forward_to_lucidtree("/api/models/", method="GET")


class AnalyzeView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "analyze"

    def post(self, request: Request) -> Response:
        if not request.data:
            return Response(
                {"error": "No data provided"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return forward_to_lucidtree("/api/analyze/", request.data)


class WinrateView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "winrate"

    def post(self, request: Request) -> Response:
        if not request.data:
            return Response(
                {"error": "No data provided"}, status=status.HTTP_400_BAD_REQUEST
            )
        return forward_to_lucidtree("/api/winrate/", request.data)


class GetGameDataView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        if not request.data:
            return Response(
                {"error": "No data provided"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = request.data.get("sgf_file_data")
        if not isinstance(data, str) or not data.strip():
            return Response(
                {"message": "sgf_file_data must be a non-empty string"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            game = sgf.Sgf_game.from_string(data)
        except ValueError as error:
            return Response(
                {"message": f"Invalid sgf data: {error}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Keep passes as (color, None); drop only nodes with no move at all
        # (the root and any setup/comment-only nodes).
        moves = [
            move
            for move in (node.get_move() for node in game.get_main_sequence())
            if move[0] is not None
        ]
        black_stones, white_stones, _ = game.get_root().get_setup_stones()
        setup_stones = [("b", point) for point in sorted(black_stones)] + [
            ("w", point) for point in sorted(white_stones)
        ]
        game_size = game.get_size()
        try:
            game_komi = game.get_komi() if game.get_root().has_property("KM") else None
        except ValueError as error:
            return Response(
                {"message": f"Invalid komi: {error}"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        black_player = game.get_player_name("b")
        white_player = game.get_player_name("w")
        winner = game.get_winner()

        game_data = {
            "moves": moves,
            "setup_stones": setup_stones,
            "size": game_size if game_size else None,
            "komi": game_komi,
            "players": {
                "black": black_player if black_player else "Unknown",
                "white": white_player if white_player else "Unknown",
            },
            "winner": winner if winner else "Unknown",
        }

        return Response(
            game_data,
            status=status.HTTP_200_OK,
        )


class GameCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        games = (
            Game.objects.filter(user=request.user)
            .annotate(
                analysis_count=Count("analysis_sessions"),
                last_analyzed_at=Max("analysis_sessions__created_at"),
            )
            .order_by("-updated_at")
        )
        serializer = GameListSerializer(games, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request: Request) -> Response:
        serializer = GameCreateSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        game = serializer.save()
        return Response(
            GameDetailSerializer(game).data,
            status=status.HTTP_201_CREATED,
        )


class GameDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request, game_id: str) -> Response:
        game = get_object_or_404(Game, id=game_id, user=request.user)
        serializer = GameDetailSerializer(game)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request: Request, game_id: str) -> Response:
        game = get_object_or_404(Game, id=game_id, user=request.user)
        game.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AnalysisSessionCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, game_id: str) -> Response:
        game = get_object_or_404(Game, id=game_id, user=request.user)
        serializer = AnalysisSessionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        config = serializer.validated_data["analysis_config"]
        results = serializer.validated_data["results"]

        # If the latest session for this game already uses the same config,
        # overwrite it instead of creating a duplicate row.
        latest = game.analysis_sessions.order_by("-created_at").first()
        if latest is not None and latest.analysis_config == config:
            latest.results = results
            latest.save(update_fields=["results"])
            return Response(
                AnalysisSessionDetailSerializer(latest).data,
                status=status.HTTP_200_OK,
            )

        session = AnalysisSession.objects.create(
            game=game,
            analysis_config=config,
            results=results,
        )
        return Response(
            AnalysisSessionDetailSerializer(session).data,
            status=status.HTTP_201_CREATED,
        )


class AnalysisSessionDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request, game_id: str, session_id: str) -> Response:
        session = get_object_or_404(
            AnalysisSession, id=session_id, game__id=game_id, game__user=request.user
        )
        serializer = AnalysisSessionDetailSerializer(session)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request: Request, game_id: str, session_id: str) -> Response:
        session = get_object_or_404(
            AnalysisSession, id=session_id, game__id=game_id, game__user=request.user
        )
        session.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
