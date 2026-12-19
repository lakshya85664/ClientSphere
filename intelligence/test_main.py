from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_csv():
    rows = client.post("/preview", json={"csv_text": "name,email\n A ,X@B.IN\nB,x@b.in\nC,wrong"}).json()
    assert [r["status"] for r in rows] == ["ready", "duplicate", "invalid"]
    assert rows[0]["email"] == "x@b.in"


def test_bounds():
    for data in ["", "name,email", "a,b\nx,y", 'name,email\n"unclosed', "name,email\n" + "X,y\n"*251]:
        assert client.post("/preview", json={"csv_text": data}).status_code == 422


def test_forecast():
    assert client.post("/forecast", json=[]).json()["velocity"] is None
    rows = [dict(amount=100, stage=s, days=2) for s in ["Won", "Lost", "Qualified"]]
    assert client.post("/forecast", json=rows).json() == dict(open=100, weighted=50, conversion=.5, velocity=25, won=100)


def test_bad_amount():
    assert client.post("/forecast", json=[dict(amount=-1, stage="Won", days=1)]).status_code == 422


def test_configured_forecast_weights():
    rows = [dict(amount=1000,stage="Discovery",days=2,weight=10),
            dict(amount=1000,stage="Proposal",days=2,weight=90)]
    assert client.post("/forecast",json=rows).json()["weighted"] == 1000
    assert client.post("/forecast",json=[dict(rows[0],weight=101)]).status_code == 422
