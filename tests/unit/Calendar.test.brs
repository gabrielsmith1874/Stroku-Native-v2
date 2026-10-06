function test_entries_split_by_today() as string
    metas = [
        { id: "s1", name: "One", videos: [{ id: "a", released: "2026-03-01T00:00:00.000Z" }, { id: "b", released: "2026-03-10T00:00:00.000Z" }, { id: "c", released: "2026-03-20T00:00:00.000Z" }, { id: "x", released: "" }] },
        { id: "s2", name: "Two", videos: [{ id: "d", released: "2026-03-15T00:00:00.000Z" }] },
        { id: "s3", name: "No videos" }
    ]
    r = calendarEntries(metas, "2026-03-10")
    up = ""
    for each e in r.upcoming
        up += e.video.id
    end for
    rec = ""
    for each e in r.recent
        rec += e.video.id
    end for
    err = assertEqual(up, "bdc", "upcoming soonest first, today included")
    if err <> "" then return err
    err = assertEqual(rec, "a", "recent")
    if err <> "" then return err
    err = assertEqual(r.upcoming[0].status, "today", "today status")
    if err <> "" then return err
    return assertEqual(r.upcoming[1].status, "upcoming", "upcoming status")
end function

function test_entries_capped_at_twelve() as string
    videos = []
    for i = 1 to 20
        d = StrI(i).Trim()
        if i < 10 then d = "0" + d
        videos.push({ id: d, released: "2026-01-" + d + "T00:00:00Z" })
    end for
    r = calendarEntries([{ id: "s", name: "S", videos: videos }], "2026-02-01")
    err = assertEqual(r.recent.count(), 12, "cap")
    if err <> "" then return err
    return assertEqual(r.recent[0].video.id, "20", "newest first")
end function

function test_chip_and_series_ids() as string
    c = calendarChip("2026-03-05")
    err = assertEqual(c.day + " " + c.month, "5 Mar", "chip")
    if err <> "" then return err
    lib = { a: { type: "series", removed: false }, b: { type: "movie" }, c: { type: "series", removed: true } }
    return assertEqual(FormatJson(calendarSeriesIds(lib)), "[" + Chr(34) + "a" + Chr(34) + "]", "series only, not removed")
end function

function test_same_day_order_ignores_meta_order() as string
    a = { id: "tt1", name: "A", videos: [{ id: "a", released: "2026-03-01T00:00:00Z" }] }
    b = { id: "tt2", name: "B", videos: [{ id: "b", released: "2026-03-01T00:00:00Z" }] }
    first = calendarEntries([a, b], "2026-04-01").recent
    second = calendarEntries([b, a], "2026-04-01").recent
    return assertEqual(first[0].video.id + first[1].video.id, second[0].video.id + second[1].video.id, "stable order")
end function
