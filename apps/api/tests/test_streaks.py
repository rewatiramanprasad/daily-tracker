from datetime import date, timedelta

from app.services.streaks import streaks

D = date(2026, 11, 30)


def days(*offsets):
    """days(0, 1, 2) → today, yesterday, the day before."""
    return {D - timedelta(days=o) for o in offsets}


def test_no_days_means_no_streak():
    assert streaks(set(), D) == (0, 0)


def test_counts_back_from_today_when_today_is_done():
    assert streaks(days(0, 1, 2), D) == (3, 3)


def test_today_not_done_yet_keeps_yesterdays_streak_alive():
    assert streaks(days(1, 2), D) == (2, 2)


def test_a_missed_day_breaks_the_streak():
    # done today, missed yesterday, done 3 days before that
    assert streaks(days(0, 2, 3, 4), D) == (1, 3)


def test_missing_today_and_yesterday_means_zero():
    assert streaks(days(2, 3), D) == (0, 2)


def test_best_is_the_longest_run_ever():
    assert streaks(days(0, 1) | days(10, 11, 12, 13, 14), D) == (2, 5)


def test_days_after_the_date_are_ignored_for_the_current_streak():
    # Looking at an earlier date: the run up to it, not what came later.
    assert streaks(days(0, 1, 2), D - timedelta(days=1))[0] == 2
