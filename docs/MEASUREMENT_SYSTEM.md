# Measurement system

Source: `src/core/units/length.ts`, tests in `tests/units.test.ts`.

## Internal unit

Every length in the model is in **inches**, stored as a 64-bit float. Angles are in degrees.

Fractions of an inch with a power-of-two denominator (1/2, 1/4 … 1/64 and finer) are exactly representable, so adding
and subtracting tape-measure fractions accumulates no error. Typed values go through an exact rational number first,
so `12' 6-3/8"` becomes exactly 150.375.

Values that are not dyadic (for example `0.1"`, `305mm`, or a length that comes out of trigonometry such as the side of
a 16-sided perimeter) are stored to float64 precision, about 1e-13 inch at deck scale. They are **not** rounded to the
display precision. What you see is rounded; what is stored is not.

## What you can type

| Typed | Meaning |
| --- | --- |
| `12'` | 12 feet |
| `12' 6"` or `12'6` | 12 ft 6 in |
| `12' 6-3/8"`, `12'-6 3/8"`, `12' 6 3/8` | 12 ft 6-3/8 in |
| `150 3/8"`, `150-3/8` | 150-3/8 in |
| `150.375"`, `150.375` | decimal inches |
| `1/2"`, `3/16`, `0.125"` | fractions and decimals of an inch |
| `10ft 2in` | words work too |
| `305mm`, `30.5cm`, `2.5m` | metric, converted at 25.4 mm per inch |
| `-2 1/4` | negative, where a direction makes sense |

A bare number is inches. Anything that cannot be read is refused with a message; the field keeps the previous value.

## Display

Settings → precision: nearest 1/2, 1/4, 1/8, **1/16 (default)**, 1/32, 1/64, or decimal inches.
Format: `7' 6-1/2"`, `10' 0"`, `5-1/2"`. Settings also offers inches-only and millimetre display.

Rounding is to the nearest fraction. Because display is rounded, two pieces shown as the same length can differ by
less than half the display step. To see more, switch the precision to 1/64" or decimal.

## Nominal and actual lumber sizes

`src/core/lumber/library.ts` holds the table (2x4 = 1-1/2 × 3-1/2, 5/4x6 = 1 × 5-1/2, 6x6 = 5-1/2 × 5-1/2, …).
Settings → Lumber sizes edits it; changes are saved in the project. Real boards vary — measure your stock and correct
the table before trusting a cut list.

## Tolerances used in geometry

| Name | Value | Meaning |
| --- | --- | --- |
| length | 0.000001" | lengths closer than this are equal |
| curve | 0.005" | greatest gap between a true circle and the facets used to cut it |
| contact | 1/32" | overlaps shallower than this count as touching |
| minVolume | 0.0001 in³ | less than this left means the cut removed the whole piece |

The display mesh is 32-bit; positions on screen are good to roughly 0.0001" at deck scale. Measurements are always
computed from the 64-bit model, not from the picture.
