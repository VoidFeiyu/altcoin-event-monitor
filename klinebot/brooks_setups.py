"""Closed-candle observations for the Brooks research page."""
from dataclasses import dataclass
from decimal import Decimal


@dataclass
class Breakout:
    level: float
    followed: bool = False
    tested: bool = False


def candidates(points, interval_ms):
    """Observe follow-through and the first honest level test on either side."""
    levels = {1: None, -1: None}
    active = {}
    history = []
    result = []
    precision = 0
    for bar in points:
        if bar['gap'] or (history and bar['time'] != history[-1]['time'] + interval_ms):
            history.clear()
            active.clear()
            levels = {1: None, -1: None}
        if bar['partial'] or not bar['trades']:
            history.clear()
            active.clear()
            levels = {1: None, -1: None}
            continue
        precision = max(precision, *(-Decimal(str(bar[k])).normalize().as_tuple().exponent
                                    for k in ('open', 'high', 'low', 'close')))
        if history:
            previous = history[-1]
            for direction in (1, -1):
                title = []
                watch = active.get(direction)
                if watch:
                    beyond = direction * (bar['close'] - watch.level)
                    if beyond < 0:
                        active.pop(direction)
                    else:
                        favorable = direction * (bar['close'] - bar['open']) > 0
                        if not watch.followed and favorable and direction * (bar['close'] - previous['close']) > 0:
                            watch.followed = True
                            title.append('突破跟进')
                        opposite = bar['low'] if direction == 1 else bar['high']
                        if not watch.tested and direction * (opposite - watch.level) <= 0:
                            watch.tested = True
                            if beyond > 0 and favorable:
                                title.append('回测收回')
                        if title:
                            extreme = bar['high'] if direction == 1 else bar['low']
                            entry = Decimal(str(extreme)) + direction * Decimal(1).scaleb(-precision)
                            if entry > 0:
                                result.append(dict(at=bar['time'], direction=direction, kind='／'.join(title),
                                                   boundary=watch.level, entry=float(entry)))
                reference = levels[direction]
                if (reference is not None and direction * (bar['close'] - reference) > 0
                        and direction * (previous['close'] - reference) <= 0
                        and (direction not in active or active[direction].level != reference)):
                    active[direction] = Breakout(reference)
        if len(history) == 2:
            left, pivot = history
            for direction, name in ((1, 'high'),(-1, 'low')):
                a = direction * (pivot[name] - left[name])
                b = direction * (pivot[name] - bar[name])
                if a >= 0 and b >= 0 and (a > 0 or b > 0):
                    levels[direction] = pivot[name]
            history.pop(0)
        history.append(bar)
    return list(reversed(result))
