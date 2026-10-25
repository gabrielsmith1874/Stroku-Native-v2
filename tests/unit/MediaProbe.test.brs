' Headers built like a real mkvmerge file; HEVC6 carries the codec private
' bytes of the 4K Solo Leveling release that froze the owner's TV.
function probeBytes(hex as string) as object
    b = CreateObject("roByteArray")
    b.FromHexString(hex)
    return b
end function

function probeFixtures() as object
    head = "1a45dfa38b4282886d6174726f736b611853806701ffffffffffffff1549a966872ad7b1830f4240eca8000000000000000000000000000000000000000000000000000000000000000000000000000000001654ae6b"
    return {
        hevc6: head + "c9ae8dd781028381028685415f414143aeb8d781018381018690565f4d504547482f49534f2f4845564363a293010220000000900000000000b4f000fcfdfafae088b0820f00ba8208701f43b67501ffffffffffffff",
        hevc51: head + "c9ae8dd781028381028685415f414143aeb8d781018381018690565f4d504547482f49534f2f4845564363a293010220000000900000000000990000fcfdfafae088b0820f00ba8208701f43b67501ffffffffffffff",
        avc: head + "bbae8dd781028381028685415f414143aeaad78101838101868f565f4d504547342f49534f2f41564363a28601640028ffe1e088b0820780ba8204381f43b67501ffffffffffffff",
        av1: head + "afae8dd781028381028685415f414143ae9ed781018381018685565f41563163a284810d0c00e088b0820f00ba8208701f43b67501ffffffffffffff"
    }
end function

function test_probe_reads_hevc_profile_level_and_size() as string
    info = mediaProbeMkv(probeBytes(probeFixtures().hevc6))
    if info = invalid then return "no video track found"
    err = assertEqual(info.codec, "hevc", "codec")
    if err <> "" then return err
    err = assertEqual(info.profile, "main 10", "profile")
    if err <> "" then return err
    err = assertEqual(info.level, "6.0", "level")
    if err <> "" then return err
    err = assertEqual(info.width, 3840, "width")
    if err <> "" then return err
    err = assertEqual(info.height, 2160, "height")
    if err <> "" then return err
    return assertEqual(info.bitDepth, 10, "bit depth")
end function

function test_probe_reads_avc_and_av1() as string
    avc = mediaProbeMkv(probeBytes(probeFixtures().avc))
    err = assertEqual(avc.codec + " " + avc.profile + " " + avc.level, "avc high 4.0", "avc")
    if err <> "" then return err
    av1 = mediaProbeMkv(probeBytes(probeFixtures().av1))
    return assertEqual(av1.codec + " " + av1.profile + " " + av1.level, "av1 main 5.1", "av1")
end function

function test_probe_gives_up_on_other_data() as string
    if mediaProbeMkv(probeBytes("00000020667479706d703432")) <> invalid then return "an MP4 header parsed as MKV"
    if mediaProbeMkv(probeBytes(Left(probeFixtures().hevc6, 200))) <> invalid then return "a header cut before Tracks parsed"
    if mediaProbeMkv(probeBytes("")) <> invalid then return "empty data parsed"
    return ""
end function

function test_probe_flags_what_the_tv_cannot_decode() as string
    fx = probeFixtures()
    hevc6 = mediaProbeMkv(probeBytes(fx.hevc6))
    avc = mediaProbeMkv(probeBytes(fx.avc))
    av1 = mediaProbeMkv(probeBytes(fx.av1))
    cases = [
        [hevc6, "", "block", "HEVC level 6.0 the TV said yes to"],
        [hevc6, "level", "block", "HEVC level 6.0 the TV refused"],
        [mediaProbeMkv(probeBytes(fx.hevc51)), "", "", "HEVC level 5.1"],
        [av1, "codec", "block", "AV1 the TV lacks"],
        [av1, "container", "block", "AV1 in MKV the TV lacks"],
        [avc, "answer", "block", "no firmware answer"],
        [avc, "level", "anyway", "a refused H.264 level"],
        [avc, "profile", "anyway", "a refused H.264 profile"],
        [invalid, "", "", "an unreadable file"]
    ]
    for each c in cases
        err = assertEqual(mediaProbeVerdict(c[0], c[1]), c[2], c[3])
        if err <> "" then return err
    end for
    return assertEqual(mediaProbeLabel(mediaProbeMkv(probeBytes(fx.hevc6))), "HEVC Main 10, level 6.0, 3840x2160", "label")
end function

function test_probe_decode_query() as string
    q = mediaProbeDecodeQuery(mediaProbeMkv(probeBytes(probeFixtures().hevc6)))
    return assertEqual(q.Codec + "|" + q.Profile + "|" + q.Level + "|" + q.Container, "hevc|main 10|6.0|mkv", "query")
end function

' Answers the way the owner's Hisense (Roku OS 15.3.4) did in the debugger:
' one key refused at a time, level before profile, and Level matched against
' the listed values rather than used as a ceiling.
function probeFakeTv() as object
    return { CanDecodeVideo: probeFakeDecode }
end function

function probeFakeDecode(q as object) as object
    codecs = {
        "mpeg4 avc": { levels: ["4.1", "4.2"], profiles: ["main", "high"] },
        hevc: { levels: ["3.0", "3.1", "4.0", "4.1", "5.0", "5.1"], profiles: ["main", "main 10"] }
    }
    c = codecs[q.Codec]
    if c = invalid then return { result: false, updated: "codec", codec: ["hevc", "mpeg4 avc"] }
    if q.Level <> invalid and not probeListHas(c.levels, q.Level) then return { result: false, updated: "level", level: c.levels }
    if q.Profile <> invalid and not probeListHas(c.profiles, q.Profile) then return { result: false, updated: "profile", profile: c.profiles }
    return { result: true }
end function

function probeListHas(list as object, value as string) as boolean
    for each v in list
        if v = value then return true
    end for
    return false
end function

function probeNoAnswer(_q as object) as dynamic
    return invalid
end function

function test_probe_decodes_levels_below_the_listed_ones() as string
    tv = probeFakeTv()
    ' The 1080p H.264 High 4.0 file a user's Roku TV was told it cannot play.
    err = assertEqual(mediaProbeRefusal(tv, mediaProbeDecodeQuery(mediaProbeMkv(probeBytes(probeFixtures().avc)))), "", "H.264 High 4.0")
    if err <> "" then return err
    err = assertEqual(mediaProbeRefusal(tv, { Codec: "mpeg4 avc", Profile: "main", Level: "3.1", Container: "mkv" }), "", "H.264 Main 3.1")
    if err <> "" then return err
    return assertEqual(mediaProbeRefusal(tv, mediaProbeDecodeQuery(mediaProbeMkv(probeBytes(probeFixtures().hevc51)))), "", "HEVC Main 10 5.1")
end function

function test_probe_names_what_the_tv_refuses() as string
    tv = probeFakeTv()
    cases = [
        [mediaProbeDecodeQuery(mediaProbeMkv(probeBytes(probeFixtures().hevc6))), "level", "HEVC level 6.0"],
        [{ Codec: "mpeg4 avc", Profile: "high", Level: "5.1", Container: "hls" }, "level", "4K H.264"],
        ' The level is refused first; the profile must still be checked.
        [{ Codec: "mpeg4 avc", Profile: "high 10", Level: "4.0", Container: "mkv" }, "profile", "H.264 High 10"],
        [mediaProbeDecodeQuery(mediaProbeMkv(probeBytes(probeFixtures().av1))), "codec", "AV1"]
    ]
    for each c in cases
        err = assertEqual(mediaProbeRefusal(tv, c[0]), c[1], c[2])
        if err <> "" then return err
    end for
    return assertEqual(mediaProbeRefusal({ CanDecodeVideo: probeNoAnswer }, { Codec: "hevc", Level: "4.1" }), "answer", "no answer")
end function

function test_probe_names_the_container_the_bytes_show() as string
    cases = [
        [probeFixtures().hevc6, "mkv", "MKV"],
        ' Torrentio's failed_access_v3.mp4, served for a .mkv link.
        ["000000206674797069736f6d00000200", "mp4", "MP4"],
        ["3c21444f43545950452068746d6c3e", "", "an HTML page"],
        ["", "", "no bytes"]
    ]
    for each c in cases
        err = assertEqual(mediaProbeContainer(probeBytes(c[0])), c[1], c[2])
        if err <> "" then return err
    end for
    return ""
end function

function test_probe_element_ids_are_exact_integers() as string
    el = mediaProbeElement(probeBytes(probeFixtures().hevc6), 0)
    if el.id <> &h1A45DFA3 then return "EBML id not exact"
    t = LCase(type(el.id))
    if t <> "integer" and t <> "roint" and t <> "rointeger" then return "id is " + type(el.id) + ", which Roku may round"
    return ""
end function

function test_probe_trace_lists_walked_elements() as string
    return assertEqual(Left(mediaProbeTrace(probeBytes(probeFixtures().hevc6)), 34), "1a45dfa3@0 18538067@16 1549a966@28", "trace")
end function

function test_probe_reads_the_first_audio_codec() as string
    err = assertEqual(mediaProbeMkv(probeBytes(probeFixtures().hevc6)).audio, "aac", "A_AAC")
    if err <> "" then return err
    ' Same header with A_DTS in place of A_AAC (both five bytes).
    dts = probeFixtures().hevc6.Replace("415f414143", "415f445453")
    return assertEqual(mediaProbeMkv(probeBytes(dts)).audio, "dts", "A_DTS")
end function

function test_audio_codec_names() as string
    pairs = [["A_DTS/LOSSLESS", "dts"], ["A_TRUEHD", "truehd"], ["A_EAC3", "eac3"], ["A_AC3", "ac3"], ["A_AAC/MPEG4/LC", "aac"], ["A_OPUS", "opus"], ["A_FLAC", "flac"], ["A_VORBIS", "vorbis"], ["A_MS/ACM", ""]]
    for each p in pairs
        err = assertEqual(mediaProbeAudioCodec(p[0]), p[1], p[0])
        if err <> "" then return err
    end for
    return ""
end function
