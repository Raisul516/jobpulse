from app.light_model import MAX_TOKENS, to_model_ids


def test_shifts_pieces_and_adds_start_and_end():
    assert to_model_ids([5, 0, 9]) == [0, 6, 3, 10, 2]


def test_cuts_long_texts_but_keeps_the_end_marker():
    ids = to_model_ids(list(range(1, 500)))
    assert len(ids) == MAX_TOKENS
    assert ids[-1] == 2
