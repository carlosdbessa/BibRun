from ingest.normalize import (classify_distance, display_name, format_ms, norm_name,
                              normalize_gender, parse_time_ms, slugify)


def test_norm_name():
    assert norm_name("  JOÃO  da Silva ") == "joao da silva"
    assert norm_name("Zé-Maria") == "ze-maria"


def test_display_name():
    assert display_name("JOÃO DA SILVA") == "João da Silva"
    assert display_name("Ana McLeod") == "Ana McLeod"


def test_slugify():
    assert slugify("69ª Volta a Paranhos") == "69a-volta-a-paranhos"


def test_parse_time():
    assert parse_time_ms("00:29:54") == 29 * 60_000 + 54_000
    assert parse_time_ms("31:37") == 31 * 60_000 + 37_000
    assert parse_time_ms("0:51:38.905") == (51 * 60 + 38) * 1000 + 905
    assert parse_time_ms("2:33:22") == ((2 * 60 + 33) * 60 + 22) * 1000
    assert parse_time_ms("") is None
    assert parse_time_ms("DNF") is None
    assert parse_time_ms(None) is None


def test_format():
    assert format_ms(9202000) == "2:33:22"


def test_classify():
    assert classify_distance(10000) == "10K"
    assert classify_distance(10150) == "10K"
    assert classify_distance(21097) == "HALF"
    assert classify_distance(42195) == "MARATHON"
    assert classify_distance(14000) == "OTHER"


def test_gender():
    assert normalize_gender("Masculino") == "M"
    assert normalize_gender("f") == "F"
    assert normalize_gender("") is None
