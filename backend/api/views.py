import httpx
from django.conf import settings
from django.db.models import Count, Max
from rest_framework import status  # type: ignore
from rest_framework.generics import get_object_or_404  # type: ignore
from rest_framework.permissions import AllowAny  # type: ignore
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request  # type: ignore
from rest_framework.response import Response  # type: ignore
from rest_framework.views import APIView  # type: ignore
from sgfmill import sgf  # type: ignore

from .models import AnalysisSession, Game
from .serializers import (AnalysisSessionCreateSerializer,
                          AnalysisSessionDetailSerializer,
                          GameCreateSerializer, GameDetailSerializer,
                          GameListSerializer)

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


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        return Response(
            {"message": "OK"},
            status=status.HTTP_200_OK,
        )


class AnalyzeView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        if not request.data:
            return Response(
                {"error": "No data provided"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            client = get_http_client()
            http_response = client.post(
                f"{settings.API_ENDPOINT}/api/analyze/",
                json=request.data,
            )
            http_response.raise_for_status()
            response = http_response.json()
        except httpx.HTTPError as e:
            return Response({"error": str(e)}, status=status.HTTP_502_BAD_GATEWAY)
        except ValueError:
            return Response(
                {"error": "LucidTree returned an invalid response"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            response,
            status=status.HTTP_200_OK,
        )


class WinrateView(APIView):
    permission_classes = [AllowAny]

    def post(self, request: Request) -> Response:
        if not request.data:
            return Response(
                {"error": "No data provided"}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            client = get_http_client()
            http_response = client.post(
                f"{settings.API_ENDPOINT}/api/winrate/", json=request.data
            )
            http_response.raise_for_status()
            response = http_response.json()
        except httpx.HTTPError as e:
            return Response({"error": str(e)}, status=status.HTTP_502_BAD_GATEWAY)
        except ValueError:
            return Response(
                {"error": "LucidTree returned an invalid response"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return Response(
            response,
            status=status.HTTP_200_OK,
        )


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
            game_komi = (
                game.get_komi() if game.get_root().has_property("KM") else None
            )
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
