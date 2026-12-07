from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

HANDICAP_SGF = "(;GM[1]FF[4]SZ[19]KM[0.5]HA[2]AB[dp][pd];W[dd];B[pp])"


class GetGameDataTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("get-game-data")

    def test_returns_handicap_setup_stones(self):
        response = self.client.post(
            self.url, {"sgf_file_data": HANDICAP_SGF}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json()["setup_stones"], [["b", [3, 3]], ["b", [15, 15]]]
        )
        self.assertEqual(response.json()["moves"][1], ["w", [15, 3]])

    def test_no_setup_stones_for_even_game(self):
        response = self.client.post(
            self.url,
            {"sgf_file_data": "(;GM[1]FF[4]SZ[19];B[pd];W[dd])"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["setup_stones"], [])
