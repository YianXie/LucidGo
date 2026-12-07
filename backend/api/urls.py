from django.urls import path

from . import views

urlpatterns = [
    path("health/", views.HealthView.as_view(), name="health"),
    path("models/", views.ModelsView.as_view(), name="models"),
    path("analyze/", views.AnalyzeView.as_view(), name="analyze"),
    path("winrate/", views.WinrateView.as_view(), name="winrate"),
    path("get-game-data/", views.GetGameDataView.as_view(), name="get-game-data"),
    path("games/", views.GameCreateView.as_view(), name="game-create"),
    path("games/<uuid:game_id>/", views.GameDetailView.as_view(), name="game-detail"),
    path(
        "games/<uuid:game_id>/analyses/",
        views.AnalysisSessionCreateView.as_view(),
        name="analysis-session-create",
    ),
    path(
        "games/<uuid:game_id>/analyses/<uuid:session_id>/",
        views.AnalysisSessionDetailView.as_view(),
        name="analysis-session-detail",
    ),
]
