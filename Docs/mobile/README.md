# Mobile input

Status: input rules tested (`Tools/rules_tests/p21.inc`, section Touch22). **No touch widget, layout editor or controller mapping has been built or tried on a device.**

* Every finger belongs to the first control it lands on until it lifts; a thumb sliding off a button never starts looking around. A touch on empty left-side screen does nothing; on the right side it looks.
* Virtual stick: dead zone 12%, response curve, sprint latch after holding the edge 0.35 s.
* Camera drag is limited to 45 degrees per frame so a hitch cannot spin the view.
* Aim assist: only while aiming, only when the target is visible, within 40 m and within 6 degrees, pull limited to 40 degrees a second times strength. The client reports its strength; the server accepts at most 0.5 (touch), 0.4 (controller), 0.0 (mouse) and logs anything above. This is how abuse becomes visible; the value must be tuned on real devices.
* Gyro has a dead band so a resting phone does not drift.
* Saved layouts are validated: on screen, scale 0.6 to 1.8, opacity 0.2 to 1, no overlap, 48 dp targets, no duplicates; a bad file falls back to the default layout.
* Device hot swap: HUD prompts follow the last real input; stick noise below 0.25 and mouse jitter under 2 px do not switch; never twice within a second.

To do on devices: touch latency under 80 ms measurement, thumb reach study, controller tests (Xbox, PlayStation, Switch Pro, common Android pads), tablets with keyboards.
