from datetime import date, timedelta

ONE_DAY = timedelta(days=1)


def streaks(done: set[date], on: date) -> tuple[int, int]:
    """(current, best) runs of consecutive done days.

    Current counts back from `on`. If `on` isn't done yet, the day is still in progress,
    so yesterday's streak stays alive and counting starts from yesterday.
    """
    day = on if on in done else on - ONE_DAY
    current = 0
    while day in done:
        current += 1
        day -= ONE_DAY

    best = run = 0
    previous: date | None = None
    for d in sorted(done):
        run = run + 1 if previous and d - previous == ONE_DAY else 1
        best = max(best, run)
        previous = d
    return current, best
