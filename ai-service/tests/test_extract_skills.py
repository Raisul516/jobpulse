from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_extract_skills_from_job_texts():
    r = client.post(
        "/extract-skills",
        json={"texts": [
            "We need a NodeJS developer with ReactJS, Docker and good communication skills.",
            "Accounts officer. MS Excel required.",
            "Nothing technical here.",
        ]},
    )
    assert r.status_code == 200
    first, second, third = r.json()["skills"]
    assert {"Node.js", "React", "Docker", "Communication"} <= set(first)
    assert third == []
    assert isinstance(second, list)


def test_extract_skills_limits():
    assert client.post("/extract-skills", json={"texts": []}).status_code == 422


def test_ambiguous_words_need_a_skill_list():
    texts = [
        "Express Systems Limited is hiring. We go the extra mile.",
        "Stack: Node.js, Express, MongoDB. Nice to have: Go/Rust.",
        "Experience with ExpressJS and Golang.",
    ]
    company, listed, aliases = client.post("/extract-skills", json={"texts": texts}).json()["skills"]
    assert "Express" not in company and "Go" not in company
    assert {"Express", "Go", "Rust"} <= set(listed)
    assert {"Express", "Go"} <= set(aliases)
