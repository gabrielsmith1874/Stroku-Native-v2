' Stream card fields parsed from add-on labels (docs/parity.md section 4).

function torrentio() as object
    nl = Chr(10)
    return {
        name: "[RD+] Torrentio" + nl + "1080p",
        title: "Spider-Noir S01E01 Step Into" + nl + Chr(128100) + " 2310 " + Chr(128190) + " 600.4 MB " + Chr(9881) + " EZTV",
        url: "https://example.test/a.mkv"
    }
end function

function test_card_from_torrentio_labels() as string
    c = streamCard(torrentio())
    for each pair in [["title", "Spider-Noir S01E01 Step Into"], ["badge", "[RD+]"], ["addonName", "Torrentio"], ["quality", "1080p"], ["seeds", "2310"], ["size", "600.4 MB"], ["tracker", "EZTV"]]
        err = assertEqual(c[pair[0]], pair[1], pair[0])
        if err <> "" then return err
    end for
    return ""
end function

function test_quality_from_title_when_name_is_one_line() as string
    err = assertEqual(streamQuality({ name: "Direct", title: "Movie.2019.2160p.HDR" }), "2160p", "2160p")
    if err <> "" then return err
    err = assertEqual(streamQuality({ name: "Direct", title: "movie 4K remux" }), "2160p", "4k")
    if err <> "" then return err
    err = assertEqual(streamQuality({ name: "Some 720p", title: "no hint" }), "720p", "from name")
    if err <> "" then return err
    err = assertEqual(streamQuality({ name: "", title: "1080p" }), "Direct", "empty name")
    if err <> "" then return err
    return assertEqual(streamQuality({ name: "Plain", title: "nothing" }), "Direct", "no hint")
end function

function test_addon_name_falls_back_to_source_addon() as string
    err = assertEqual(streamAddonName({ name: "[RD+]", strokuAddonName: "Comet" }), "Comet", "badge only")
    if err <> "" then return err
    return assertEqual(streamAddonName({ title: "Only title" }), "Only title", "title used when no name")
end function

function test_seeds_label_forms() as string
    err = assertEqual(streamSeeds("Seeders: 45 1.2 GB"), "45", "label before")
    if err <> "" then return err
    err = assertEqual(streamSeeds("120 seeds 2 GB"), "120", "label after")
    if err <> "" then return err
    return assertEqual(streamSeeds("nothing here"), "", "none")
end function

function test_size_forms() as string
    err = assertEqual(streamSize("1.4GB x264"), "1.4GB", "attached unit")
    if err <> "" then return err
    err = assertEqual(streamSize("size 3.2 GiB"), "3.2 GiB", "separate unit")
    if err <> "" then return err
    return assertEqual(streamSize("no size"), "", "none")
end function

function test_tracker_after_size_and_fallback() as string
    err = assertEqual(streamTracker("2.1 GB YTS", "Torrentio"), "YTS", "after size")
    if err <> "" then return err
    err = assertEqual(streamTracker("provider: 1337x", "Torrentio"), "1337x", "label")
    if err <> "" then return err
    return assertEqual(streamTracker("", "Torrentio"), "Torrentio", "fallback")
end function

function test_metadata_line_prefers_title_lines_with_size() as string
    nl = Chr(10)
    s = { title: "Name" + nl + "seeds: 9 700 MB", description: "1 GB elsewhere" }
    return assertEqual(streamMetadataLine(s), "seeds: 9 700 MB", "title line")
end function

function test_playable_filter_counts_torrents() as string
    raw = [{ url: " https://a.test/x.mp4 " }, { infoHash: "abc" }, { ytId: "y" }, { url: "" }, { url: "https://b.test/y.m3u8" }]
    r = streamFilterPlayable(raw, "Addon")
    err = assertEqual(r.streams.count(), 2, "playable count")
    if err <> "" then return err
    err = assertEqual(r.torrentOnly, 1, "torrent-only count")
    if err <> "" then return err
    return assertEqual(r.streams[0].strokuAddonName, "Addon", "tagged with add-on")
end function

function test_stream_format_from_extension() as string
    cases = [["https://x/a.m3u8?t=1", "hls"], ["https://x/a.MPD", "dash"], ["https://x/a.mkv", "mkv"], ["https://x/a.m4v", "mp4"], ["https://x/a", ""]]
    for each c in cases
        err = assertEqual(streamFormat(c[0]), c[1], c[0])
        if err <> "" then return err
    end for
    return ""
end function

function test_phone_server_turns_torrents_into_urls() as string
    hash = "0123456789abcdef0123456789abcdef01234567"
    raw = [{ url: "https://a.test/x.mp4" }, { infoHash: hash, fileIdx: 2, sources: ["tracker:udp://t.test:1/announce", "dht:" + hash] }, { infoHash: hash }]
    r = streamFilterPlayable(raw, "Torrentio", "http://10.0.0.5:11470/")
    err = assertEqual(r.streams.count(), 3, "torrents become playable")
    if err <> "" then return err
    err = assertEqual(r.torrentOnly, 0, "nothing left torrent-only")
    if err <> "" then return err
    err = assertEqual(r.streams[1].url, "http://10.0.0.5:11470/" + hash + "/2?tr=udp%3A%2F%2Ft.test%3A1%2Fannounce", "url with tracker")
    if err <> "" then return err
    err = assertEqual(r.streams[2].url, "http://10.0.0.5:11470/" + hash + "/-1", "no fileIdx picks on the phone")
    if err <> "" then return err
    return assertEqual(r.streams[1].strokuViaPhone = true and r.streams[0].strokuViaPhone <> true, true, "only torrents are via phone")
end function

function test_direct_streams_stay_ahead_of_phone_streams() as string
    list = [{ url: "p1", strokuViaPhone: true }, { url: "d1" }, { url: "p2", strokuViaPhone: true }, { url: "d2" }]
    out = ""
    for each s in streamDirectFirst(list)
        out += s.url + ","
    end for
    return assertEqual(out, "d1,d2,p1,p2,", "debrid and direct links first, in order")
end function

function test_stream_server_address_forms() as string
    err = assertEqual(streamServerNormalize(" 10.0.0.5 "), "http://10.0.0.5:11470", "bare IP gets scheme and port")
    if err <> "" then return err
    err = assertEqual(streamServerNormalize("http://10.0.0.5:8000/"), "http://10.0.0.5:8000", "kept, trailing slash dropped")
    if err <> "" then return err
    err = assertEqual(streamServerNormalize("10.0.0.5:11470"), "http://10.0.0.5:11470", "IP with port")
    if err <> "" then return err
    err = assertEqual(streamServerNormalize("ftp://x"), "", "other schemes rejected")
    if err <> "" then return err
    return assertEqual(streamServerNormalize(""), "", "empty is off")
end function

function test_torrent_wait_in_seconds() as string
    err = assertEqual(streamWaitSeconds("10"), 600, "ten minutes")
    if err <> "" then return err
    ' A missing or damaged value waits the old two minutes.
    err = assertEqual(streamWaitSeconds(""), 120, "missing")
    if err <> "" then return err
    return assertEqual(streamWaitSeconds("x"), 120, "damaged")
end function

function test_stats_url_sits_before_the_trackers_and_asks_the_wait() as string
    err = assertEqual(streamStatsUrl("http://10.0.0.80:11470/abc/2?tr=udp%3A%2F%2Ft", 300), "http://10.0.0.80:11470/abc/2/stats.json?tr=udp%3A%2F%2Ft&wait=300", "with trackers")
    if err <> "" then return err
    return assertEqual(streamStatsUrl("http://10.0.0.80:11470/abc/-1", 120), "http://10.0.0.80:11470/abc/-1/stats.json?wait=120", "without")
end function

function test_size_bytes() as string
    if Abs(streamSizeBytes("1.5GB") - 1.5# * 1073741824#) > 1024 then return "attached GB"
    if Abs(streamSizeBytes("700 MB") - 700# * 1048576#) > 1024 then return "separate MB"
    if Abs(streamSizeBytes("3.2 GiB") - 3.2# * 1073741824#) > 1024 then return "GiB"
    if streamSizeBytes("") <> 0 then return "unknown"
    return ""
end function

function test_phone_download_too_slow_for_the_bitrate() as string
    ' A 24 GB 4K release of a two-hour film needs about 3.6 MB/s.
    size = 24# * 1073741824#
    if not streamTooSlow(1000000, size, 7200) then return "1 MB/s for a 4K remux"
    if streamTooSlow(5000000, size, 7200) then return "fast enough"
    if streamTooSlow(1000000, 2.4# * 1073741824#, 7200) then return "a 1080p release at the same speed"
    if streamTooSlow(0, size, 7200) then return "no rate reported: already on the phone"
    if streamTooSlow(1000000, 0, 7200) then return "size unknown"
    if streamTooSlow(1000000, size, 0) then return "runtime unknown"
    return ""
end function

function test_mbps_label() as string
    err = assertEqual(streamMbps(1000000), "8", "whole")
    if err <> "" then return err
    return assertEqual(streamMbps(3579139), "28.6", "one decimal")
end function

function test_torrentio_4k_label_reads_as_2160p() as string
    s = { name: "[RD+] Torrentio" + Chr(10) + "4k", title: "Solo Leveling S2 Complete - Eng Dub - 2160p SDR 2.0 MKV -Mesc" }
    return assertEqual(streamQualityHint(streamQuality(s), false), "2160p", "torrentio 4k")
end function
