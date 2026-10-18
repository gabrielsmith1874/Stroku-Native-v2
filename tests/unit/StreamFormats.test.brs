' Formats read from stream labels, and what a TV that lacks them makes of the
' list (D32).

function allCaps() as object
    return { hevc: true, hevc10: true, uhd: true, av1: true, dv: true, dts: true, truehd: true, eac3: true }
end function

function capsWithout(keys as object) as object
    caps = allCaps()
    for each k in keys
        caps[k] = false
    end for
    return caps
end function

function test_formats_from_torrentio_labels() as string
    nl = Chr(10)
    f = streamFormats({ name: "[RD+] Torrentio" + nl + "4k DV | HDR", title: "Show.S01E01.2160p.WEB-DL.DDP5.1.Atmos.DV.HDR.H.265-GRP" + nl + Chr(128100) + " 5 " + Chr(128190) + " 4 GB" })
    err = assertEqual(f.video, "hevc", "H.265")
    if err <> "" then return err
    if not f.uhd or not f.dv or not f.hdr then return "4k, DV and HDR: " + FormatJson(f)
    return assertEqual(f.audio.join(","), "eac3", "DDP")
end function

function test_formats_from_common_release_names() as string
    f = streamFormats({ title: "Movie.2019.1080p.BluRay.x265.10bit.DTS-HD.MA.5.1-GRP" })
    if f.video <> "hevc" or not f.tenBit or f.audio.join(",") <> "dts" then return "x265 10bit DTS-HD: " + FormatJson(f)
    f = streamFormats({ title: "Movie 2021 1080p WEB AV1 Opus" })
    if f.video <> "av1" then return "AV1: " + FormatJson(f)
    f = streamFormats({ title: "Movie.2160p.UHD.BluRay.REMUX.TrueHD.Atmos.7.1.HEVC" })
    if f.audio.join(",") <> "truehd" or not f.uhd then return "TrueHD remux: " + FormatJson(f)
    f = streamFormats({ title: "Direct", behaviorHints: { filename: "Movie.Dolby.Vision.2160p.mkv" } })
    if not f.dv then return "filename and spaced Dolby Vision: " + FormatJson(f)
    f = streamFormats({ title: "Movie.1080p.DVDRip.HDRip.x264.AAC" })
    if f.video <> "avc" or f.dv or f.hdr or f.audio.count() <> 0 then return "DVDRip and HDRip are not DV or HDR: " + FormatJson(f)
    return ""
end function

function test_unsupported_reasons() as string
    hevc10 = streamFormats({ title: "x265 10bit DTS" })
    err = assertEqual(streamUnsupported(hevc10, allCaps()).join(","), "", "a TV that has it all")
    if err <> "" then return err
    err = assertEqual(streamUnsupported(hevc10, capsWithout(["hevc", "dts"])).join(","), "HEVC,DTS", "no HEVC or DTS decoder")
    if err <> "" then return err
    err = assertEqual(streamUnsupported(hevc10, capsWithout(["hevc10", "dts"])).join(","), "HEVC 10-bit,DTS", "8-bit HEVC only")
    if err <> "" then return err
    hdr = streamFormats({ title: "2160p HDR HEVC" })
    err = assertEqual(streamUnsupported(hdr, capsWithout(["hevc10", "uhd"])).join(","), "4K,HEVC 10-bit", "HDR10 is 10-bit")
    if err <> "" then return err
    dvOnly = streamFormats({ title: "1080p DV x265" })
    err = assertEqual(streamUnsupported(dvOnly, capsWithout(["dv"])).join(","), "Dolby Vision", "Dolby Vision without an HDR layer")
    if err <> "" then return err
    both = streamFormats({ title: "1080p DV HDR x265" })
    err = assertEqual(streamUnsupported(both, capsWithout(["dv"])).join(","), "", "HDR fallback plays")
    if err <> "" then return err
    return assertEqual(streamUnsupported(streamFormats({ title: "AV1 TrueHD DDP" }), capsWithout(["av1", "truehd", "eac3"])).join(","), "AV1,TrueHD,Dolby Digital Plus", "the rest")
end function

function sampleStreams() as object
    return [{ title: "a x265" }, { title: "b x264" }, { title: "c HEVC" }, { title: "d AVC" }]
end function

function titles(list as object) as string
    out = []
    for each s in list
        out.push(Left(s.title, 1))
    end for
    return out.join("")
end function

function test_mark_moves_unsupported_last_and_labels_them() as string
    r = streamApplyCaps(sampleStreams(), "Mark", capsWithout(["hevc"]))
    err = assertEqual(titles(r.streams), "bdac", "order")
    if err <> "" then return err
    err = assertEqual(r.streams[2].strokuUnsupported, "HEVC", "reason")
    if err <> "" then return err
    if r.streams[0].strokuUnsupported <> invalid then return "supported stream marked"
    return assertEqual(r.hidden, 0, "nothing hidden")
end function

function test_hide_drops_unsupported_but_never_everything() as string
    r = streamApplyCaps(sampleStreams(), "Hide", capsWithout(["hevc"]))
    err = assertEqual(titles(r.streams) + " " + StrI(r.hidden).Trim(), "bd 2", "hidden")
    if err <> "" then return err
    r = streamApplyCaps([{ title: "a x265" }, { title: "c HEVC" }], "Hide", capsWithout(["hevc"]))
    err = assertEqual(titles(r.streams), "ac", "all unsupported: shown, marked")
    if err <> "" then return err
    if not r.allUnsupported or r.streams[0].strokuUnsupported <> "HEVC" then return "all-unsupported warning"
    return ""
end function

function test_show_leaves_the_list_alone() as string
    r = streamApplyCaps(sampleStreams(), "Show", capsWithout(["hevc"]))
    err = assertEqual(titles(r.streams), "abcd", "order")
    if err <> "" then return err
    if r.streams[0].strokuUnsupported <> invalid then return "marked in Show mode"
    return ""
end function
