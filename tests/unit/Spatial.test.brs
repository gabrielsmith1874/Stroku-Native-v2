' Behavior of the spatial focus picker. Each test_ function returns "" on pass
' or a failure message. Run with `npm run test:unit`.

function rect(x, y, w, h) as object
    return { x: x, y: y, width: w, height: h }
end function

function test_right_picks_nearest_in_same_row() as string
    origin = rect(0, 0, 100, 100)
    cands = [rect(400, 0, 100, 100), rect(150, 0, 100, 100), rect(150, 300, 100, 100)]
    return assertEqual(kitSpatialPick(origin, cands, "right"), 1, "nearest same-row item")
end function

function test_same_row_beats_closer_offaxis() as string
    origin = rect(0, 0, 100, 100)
    ' Diagonal candidate is closer on x but in another row.
    cands = [rect(120, 160, 100, 100), rect(300, 0, 100, 100)]
    return assertEqual(kitSpatialPick(origin, cands, "right"), 1, "row-aligned item")
end function

function test_nothing_behind() as string
    origin = rect(500, 500, 100, 100)
    cands = [rect(100, 500, 100, 100), rect(500, 100, 100, 100)]
    return assertEqual(kitSpatialPick(origin, cands, "right"), -1, "no candidate to the right")
end function

function test_down_into_wide_row_container() as string
    ' A poster in shelf 1 moving down to shelf 2 (a composite spanning the row).
    origin = rect(900, 100, 200, 300)
    cands = [rect(200, 0, 1700, 400), rect(200, 460, 1700, 400), rect(0, 900, 100, 100)]
    return assertEqual(kitSpatialPick(origin, cands, "down"), 1, "next shelf")
end function

function test_overlap_from_focus_scale_still_qualifies() as string
    ' Neighbor overlaps the scaled origin by 8 px.
    origin = rect(0, 0, 216, 324)
    cands = [rect(208, 0, 200, 300)]
    return assertEqual(kitSpatialPick(origin, cands, "right"), 0, "overlapping neighbor")
end function

function test_left_from_content_to_rail() as string
    origin = rect(300, 500, 200, 300)
    rail = [rect(32, 100, 64, 64), rect(32, 500, 64, 64), rect(32, 900, 64, 64)]
    return assertEqual(kitSpatialPick(origin, rail, "left"), 1, "rail item at same height")
end function

function test_up_picks_column_aligned() as string
    origin = rect(500, 600, 200, 100)
    cands = [rect(0, 300, 200, 100), rect(520, 300, 200, 100), rect(1000, 300, 200, 100)]
    return assertEqual(kitSpatialPick(origin, cands, "up"), 1, "column-aligned item")
end function

function test_unknown_direction() as string
    return assertEqual(kitSpatialPick(rect(0, 0, 1, 1), [rect(5, 0, 1, 1)], "back"), -1, "unknown direction")
end function

function test_first_is_reading_order() as string
    cands = [rect(500, 200, 100, 100), rect(100, 210, 100, 100), rect(0, 600, 100, 100)]
    return assertEqual(kitSpatialFirst(cands), 1, "top-left item")
end function

function test_first_empty() as string
    return assertEqual(kitSpatialFirst([]), -1, "empty list")
end function

function test_up_prefers_row_above_over_button_at_rest() as string
    ' Board at rest: the first poster of a row, Watch and Save above it, and
    ' the clipped row above ending under the buttons. The row wins by 9 px,
    ' which only holds for settled rects (KScene adds scroll lag, D34).
    origin = rect(162.5, 647.75, 236, 387.25)
    cands = [rect(176, 504, 179, 52), rect(371, 504, 276, 52), rect(176, 130, 2904, 435), rect(176, 1070, 2904, 435)]
    return assertEqual(kitSpatialPick(origin, cands, "up"), 2, "row above, not Watch")
end function

function test_down_prefers_wide_row_over_offaxis_rail() as string
    ' Hero button moving down: a shelf spans far past the screen, and a rail
    ' icon sits slightly below the button at the far left.
    origin = rect(176, 648, 232, 64)
    cands = [rect(28, 720, 72, 72), rect(176, 820, 7300, 450)]
    return assertEqual(kitSpatialPick(origin, cands, "down"), 1, "shelf below, not the rail")
end function
