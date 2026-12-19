"""Payee names from bank / GPay exports: one key per shop, and a guess for well-known names."""

from app.services.payees import keyword_category, payee_key


def test_payee_key_ignores_case_spaces_and_punctuation():
    assert payee_key("  SHARMA   Kirana ") == "sharma kirana"
    assert payee_key("Sharma Kirana.") == "sharma kirana"
    assert payee_key("swiggy") == payee_key("SWIGGY")


def test_payee_key_drops_upi_noise():
    assert payee_key("Zomato Ltd") == "zomato"
    assert payee_key("BUNDL TECHNOLOGIES PVT LTD") == "bundl technologies"
    assert payee_key("Rapido Private Limited") == "rapido"


def test_payee_key_is_limited_to_100_characters():
    assert len(payee_key("x" * 300)) == 100


def test_well_known_payees_get_a_category():
    assert keyword_category("Swiggy") == ("Food", "Snacks")
    assert keyword_category("ZOMATO LTD") == ("Food", "Snacks")
    assert keyword_category("Blinkit") == ("Food", "Groceries")
    assert keyword_category("Zepto Marketplace") == ("Food", "Groceries")
    assert keyword_category("Uber India") == ("Travel", "Cab / Auto")
    assert keyword_category("Rapido") == ("Travel", "Cab / Auto")
    assert keyword_category("DMRC Delhi Metro") == ("Travel", "Metro")
    assert keyword_category("IRCTC") == ("Travel", "Bus / Train")
    assert keyword_category("Indian Oil Petrol Pump") == ("Travel", "Fuel")
    assert keyword_category("Jio Prepaid") == ("Bills", "Mobile / Internet")
    assert keyword_category("Netflix") == ("Bills", "Subscriptions")
    assert keyword_category("Apollo Pharmacy") == ("Health", "Medicine")


def test_words_must_match_whole_not_inside_other_words():
    # "uber" inside "Tuberose Florist" is not Uber.
    assert keyword_category("Tuberose Florist") is None


def test_unknown_payee_has_no_guess():
    assert keyword_category("Ramesh Kumar") is None
