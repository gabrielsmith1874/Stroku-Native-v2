function test_new_item_matches_stremio_shape() as string
    item = libraryNewItem({ id: "tt1", title: "Movie", type: "movie", poster: "p" }, false, "2026-10-06T00:00:00Z")
    err = assertEqual(item.posterShape, "poster", "posterShape")
    if err <> "" then return err
    err = assertEqual(item._ctime, "2026-10-06T00:00:00Z", "_ctime")
    if err <> "" then return err
    err = assertEqual(item._id, "tt1", "_id")
    if err <> "" then return err
    err = assertEqual(item.name, "Movie", "name from title")
    if err <> "" then return err
    if item.state.video_id <> invalid then return "video_id should be null"
    return assertEqual(item.state.timesWatched, 0, "timesWatched")
end function

function test_toggle_adds_then_removes() as string
    first = libraryToggle(invalid, { id: "tt1", name: "A", type: "movie" }, "t1")
    if first.removing then return "first toggle should add"
    second = libraryToggle(first.change, {}, "t2")
    if not second.removing then return "second toggle should remove"
    if not second.change.removed then return "removed flag"
    third = libraryToggle(second.change, {}, "t3")
    if third.removing then return "third toggle should re-add"
    return assertEqual(third.change._mtime, "t3", "mtime")
end function

function test_saved_and_watched_filters() as string
    saved = { removed: false, temp: false, state: libraryEmptyState() }
    temp = { removed: false, temp: true, state: { lastWatched: "2026-01-01", timeOffset: 5000 } }
    gone = { removed: true, temp: false, state: { lastWatched: "2026-01-01" } }
    if not libraryIsSaved(saved) or libraryIsSaved(temp) or libraryIsSaved(gone) then return "saved filter"
    if libraryIsWatched(saved) or not libraryIsWatched(temp) or libraryIsWatched(gone) then return "watched filter"
    return ""
end function

function test_sort_newest_falls_back_to_mtime() as string
    items = [
        { _id: "a", _mtime: "2026-01-01", state: { lastWatched: invalid } },
        { _id: "b", _mtime: "2025-01-01", state: { lastWatched: "2026-05-01" } },
        { _id: "c", _mtime: "2026-03-01", state: invalid }
    ]
    sorted = librarySortNewest(items)
    return assertEqual(sorted[0]._id + sorted[1]._id + sorted[2]._id, "bca", "order")
end function

function test_progress_and_resume_bounds() as string
    item = { state: { duration: 100000, timeOffset: 30000, video_id: "tt1" } }
    if Abs(libraryProgress(item) - 0.3) > 0.001 then return "progress 0.3"
    err = assertEqual(libraryResumeSeconds(item, "tt1"), 30, "resume")
    if err <> "" then return err
    err = assertEqual(libraryResumeSeconds(item, "tt2"), 0, "other video")
    if err <> "" then return err
    item.state.timeOffset = 95000
    if libraryProgress(item) <> 0 then return "progress hidden past 90%"
    err = assertEqual(libraryResumeSeconds(item, "tt1"), 0, "no resume past 90%")
    if err <> "" then return err
    item.state.timeOffset = 8000
    return assertEqual(libraryResumeSeconds(item, "tt1"), 0, "no resume under 10 s")
end function

function test_progress_movie_finish_marks_watched() as string
    item = libraryNewItem({ id: "tt1", type: "movie" }, false, "t0")
    libraryApplyProgress(item, { contentId: "tt1", type: "movie", positionSec: 600, durationSec: 6000, finished: false }, "t1")
    err = assertEqual(item.state.timeOffset, 600000, "offset ms")
    if err <> "" then return err
    libraryApplyProgress(item, { contentId: "tt1", type: "movie", positionSec: 5500, durationSec: 6000, finished: false }, "t2")
    err = assertEqual(item.state.timeOffset, 0, "offset reset past 90%")
    if err <> "" then return err
    err = assertEqual(item.state.watched, "tt1", "watched")
    if err <> "" then return err
    return assertEqual(item.state.timesWatched, 1, "timesWatched")
end function

function test_progress_series_sets_episode_bit() as string
    videos = [{ id: "tt9:1:1", season: 1, episode: 1 }, { id: "tt9:1:2", season: 1, episode: 2 }, { id: "tt9:1:3", season: 1, episode: 3 }]
    item = libraryNewItem({ id: "tt9", type: "series" }, false, "t0")
    args = { contentId: "tt9:1:2", type: "series", positionSec: 0, durationSec: 100, finished: true, seriesId: "tt9", videos: videos }
    libraryApplyProgress(item, args, "t1")
    args.contentId = "tt9:1:3"
    libraryApplyProgress(item, args, "t2")
    ids = libraryWatchedIds(item, videos)
    if ids.DoesExist("tt9:1:1") then return "episode 1 should not be watched"
    if not ids.DoesExist("tt9:1:2") or not ids.DoesExist("tt9:1:3") then return "episodes 2 and 3 watched"
    return assertEqual(Left(item.state.watched, 10), "tt9:1:3:3:", "header")
end function

function test_library_rows_split_and_sort() as string
    lib = {
        a: { _id: "a", name: "A", type: "movie", removed: false, temp: false, _mtime: "2026-01-01", state: libraryEmptyState() },
        b: { _id: "b", name: "B", type: "movie", removed: false, temp: true, _mtime: "2026-01-01", state: { lastWatched: "2026-02-01", timeOffset: 10, duration: 100 } },
        c: { _id: "c", name: "C", type: "series", removed: false, temp: false, _mtime: "2026-03-01", state: { lastWatched: "2026-03-05", timeOffset: 0, timesWatched: 1 } },
        d: { _id: "d", name: "D", type: "movie", removed: true, temp: false, _mtime: "2026-04-01", state: { lastWatched: "2026-04-01" } }
    }
    rows = libraryRows(lib)
    saved = ""
    for each it in rows.saved
        saved += it.id
    end for
    watched = ""
    for each it in rows.watched
        watched += it.id
    end for
    err = assertEqual(saved, "ca", "saved excludes temp and removed, newest first")
    if err <> "" then return err
    err = assertEqual(watched, "cb", "watched includes temp history, excludes removed")
    if err <> "" then return err
    return assertEqual(rows.watched[1].progress, 0.1, "progress carried")
end function

function test_annotate_marks_saved_and_progress_without_mutating() as string
    lib = {
        a: { _id: "a", removed: false, temp: false, state: { timeOffset: 50, duration: 100 } },
        b: { _id: "b", removed: false, temp: true, state: { timeOffset: 10, duration: 100 } }
    }
    items = [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "z", title: "Z" }]
    out = libraryAnnotate(items, lib)
    err = assertEqual(out[0].badge + "|" + out[1].badge + "|" + out[2].badge, "bookmark||", "badges")
    if err <> "" then return err
    err = assertEqual(out[1].progress, 0.1, "history-only title still shows progress")
    if err <> "" then return err
    return assertEqual(items[0].badge = invalid, true, "input untouched")
end function

function test_star_action_follows_sign_in_and_saved_state() as string
    saved = { _id: "a", removed: false, temp: false }
    history = { _id: "b", removed: false, temp: true }
    err = assertEqual(libraryActionKey(saved, false), "library.action.connect", "signed out")
    if err <> "" then return err
    err = assertEqual(libraryActionKey(saved, true), "library.action.remove", "saved")
    if err <> "" then return err
    err = assertEqual(libraryActionKey(history, true), "library.action.add", "history only")
    if err <> "" then return err
    return assertEqual(libraryActionKey(invalid, true), "library.action.add", "unknown title")
end function

function test_continue_items_in_progress_newest_first() as string
    library = {
        done: { _id: "done", type: "movie", name: "Done", removed: false, temp: false, state: { lastWatched: "2026-05-03", timeOffset: 0, duration: 100000 } },
        old: { _id: "old", type: "movie", name: "Old", removed: false, temp: true, state: { lastWatched: "2026-05-01", timeOffset: 30000, duration: 100000 } },
        recent: { _id: "recent", type: "series", name: "Recent", removed: false, temp: false, state: { lastWatched: "2026-05-02", timeOffset: 50000, duration: 100000 } },
        gone: { _id: "gone", type: "movie", name: "Gone", removed: true, temp: false, state: { lastWatched: "2026-05-04", timeOffset: 50000, duration: 100000 } }
    }
    items = libraryContinueItems(library, 20)
    err = assertEqual(items.count(), 2, "count")
    if err <> "" then return err
    err = assertEqual(items[0].id, "recent", "newest first")
    if err <> "" then return err
    err = assertEqual(items[1].id, "old", "history-only titles count")
    if err <> "" then return err
    if items[0].progress <= 0 then return "progress"
    return assertEqual(libraryContinueItems(library, 1).count(), 1, "limit")
end function
