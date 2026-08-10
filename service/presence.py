import time


PRESENCE_STALE_SECONDS = 12


def should_suppress(focused, active_number, target_number, idle_seconds,
                    idle_threshold_seconds, presence_age):
    if not focused:
        return False
    if active_number != target_number:
        return False
    if presence_age > PRESENCE_STALE_SECONDS:
        return False
    if idle_seconds >= idle_threshold_seconds:
        return False
    return True


def attending(focused, idle_seconds, idle_threshold_seconds):
    return bool(focused) and idle_seconds < idle_threshold_seconds
