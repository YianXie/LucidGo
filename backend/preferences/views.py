from rest_framework import status  # type: ignore
from rest_framework.request import Request  # type: ignore
from rest_framework.response import Response  # type: ignore
from rest_framework.views import APIView  # type: ignore

from .models import UserSettings
from .serializers import UserSettingsSerializer


class UserSettingsView(APIView):
    def get(self, request: Request) -> Response:
        serializer = UserSettingsSerializer(UserSettings.load())
        return Response(serializer.data, status=status.HTTP_200_OK)

    def put(self, request: Request) -> Response:
        serializer = UserSettingsSerializer(
            UserSettings.load(), data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
