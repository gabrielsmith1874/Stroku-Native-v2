function sampleVideos() as object
    return [
        { id: "s:2:1", season: 2, episode: 1 },
        { id: "s:1:2", season: 1, episode: 2 },
        { id: "s:0:1", season: 0, episode: 1 },
        { id: "s:1:1", season: 1, number: 1 },
        { id: "s:1:3", season: "1", episode: "3" }
    ]
end function

function test_seasons_sorted_with_specials_first() as string
    return assertEqual(FormatJson(seriesSeasons(sampleVideos())), "[0,1,2]", "seasons")
end function

function test_initial_season_prefers_one() as string
    err = assertEqual(seriesInitialSeason([0, 1, 2]), 1, "has season 1")
    if err <> "" then return err
    return assertEqual(seriesInitialSeason([0, 3]), 0, "first otherwise")
end function

function test_episodes_ordered_with_original_index() as string
    eps = seriesEpisodes(sampleVideos(), 1)
    err = assertEqual(eps.count(), 3, "count")
    if err <> "" then return err
    err = assertEqual(eps[0].video.id + "," + eps[1].video.id + "," + eps[2].video.id, "s:1:1,s:1:2,s:1:3", "order")
    if err <> "" then return err
    return assertEqual(eps[0].index, 3, "index in videos")
end function

function test_next_video_walks_seasons() as string
    v = sampleVideos()
    err = assertEqual(seriesNextVideo(v, "s:0:1").id, "s:1:1", "specials to season 1")
    if err <> "" then return err
    err = assertEqual(seriesNextVideo(v, "s:1:3").id, "s:2:1", "season boundary")
    if err <> "" then return err
    if seriesNextVideo(v, "s:2:1") <> invalid then return "last has no next"
    return ""
end function

function test_date_formatting() as string
    err = assertEqual(seriesDate("2026-01-05T00:00:00.000Z"), "Jan 5, 2026", "english long date")
    if err <> "" then return err
    err = assertEqual(seriesDate("bad"), "", "short input")
    if err <> "" then return err
    return assertEqual(seriesDate(invalid), "", "missing")
end function

function test_clock_format() as string
    err = assertEqual(appClock(65), "1:05", "minutes")
    if err <> "" then return err
    err = assertEqual(appClock(3725), "1:02:05", "hours")
    if err <> "" then return err
    return assertEqual(appClock(-3), "0:00", "negative")
end function

function test_flat_video_lists_keep_add_on_order() as string
    videos = [{ id: "c:3", title: "Newest" }, { id: "c:1", title: "Oldest" }, { id: "c:2", title: "Middle" }]
    if not seriesIsFlat(videos) then return "no seasons should read as flat"
    if seriesIsFlat([{ id: "s:1:1", season: 1, episode: 1 }]) then return "seasons are not flat"
    list = seriesEpisodes(videos, 0)
    err = assertEqual(list[0].video.id + list[1].video.id + list[2].video.id, "c:3c:1c:2", "order")
    if err <> "" then return err
    return assertEqual(seriesNextVideo(videos, "c:3").id, "c:1", "next follows the list")
end function
