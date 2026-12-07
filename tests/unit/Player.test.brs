function test_language_aliases_match_codes_and_endonyms() as string
    if not playerLanguageMatches("spa", "Spanish") then return "iso 639-2"
    if not playerLanguageMatches("es", "Spanish") then return "iso 639-1"
    if not playerLanguageMatches("Espa" + Chr(241) + "ol", "Spanish") then return "endonym with accent"
    if playerLanguageMatches("fre", "Spanish") then return "different language"
    if playerLanguageMatches("", "English") then return "empty never matches"
    return ""
end function

function test_subtitle_option_labels_count_per_language() as string
    opts = playerSubtitleOptions([{ lang: "eng", url: "a", addon: "Subs" }, { lang: "eng", url: "b" }, { lang: "xyz", url: "c" }])
    err = assertEqual(opts[0].label, "English 1 | Subs", "first english")
    if err <> "" then return err
    err = assertEqual(opts[1].label, "English 2", "second english")
    if err <> "" then return err
    return assertEqual(opts[2].label, "XYZ 1", "unknown code")
end function

function test_pick_subtitle_default_language() as string
    opts = playerSubtitleOptions([{ lang: "spa", url: "a" }, { lang: "eng", url: "b" }])
    prefs = { mode: "Default language", enabled: true, language: "English", last: "off" }
    err = assertEqual(playerPickSubtitle(opts, prefs), 1, "english track")
    if err <> "" then return err
    prefs.language = "German"
    err = assertEqual(playerPickSubtitle(opts, prefs), 0, "no match falls back to first")
    if err <> "" then return err
    prefs.enabled = false
    err = assertEqual(playerPickSubtitle(opts, prefs), -1, "disabled")
    if err <> "" then return err
    prefs.enabled = true
    prefs.language = "None"
    return assertEqual(playerPickSubtitle(opts, prefs), -1, "none")
end function

function test_pick_subtitle_last_selected() as string
    opts = playerSubtitleOptions([{ lang: "spa", url: "a" }, { lang: "eng", url: "b" }])
    prefs = { mode: "Last selected", enabled: false, language: "English", last: "Spanish" }
    err = assertEqual(playerPickSubtitle(opts, prefs), 0, "last spanish")
    if err <> "" then return err
    prefs.last = "off"
    return assertEqual(playerPickSubtitle(opts, prefs), -1, "last off")
end function

function test_pick_audio() as string
    labels = ["Japanese | Stereo", "English | 5.1", "Spanish"]
    err = assertEqual(playerPickAudio(labels, "English"), 1, "english")
    if err <> "" then return err
    err = assertEqual(playerPickAudio(labels, "Original"), 0, "original")
    if err <> "" then return err
    err = assertEqual(playerPickAudio(labels, "Any"), -1, "any")
    if err <> "" then return err
    return assertEqual(playerPickAudio(labels, "German"), -1, "missing")
end function

function test_subtitle_style_mapping() as string
    s = playerSubtitleStyle({ subtitleTextSize: "Large", subtitleTextColor: "Yellow", subtitleOutlineColor: "Black", subtitleBackdropOpacity: "50%", subtitlePosition: "Higher", subtitleFont: "Small Caps" })
    err = assertEqual(s.size, 44, "large small caps")
    if err <> "" then return err
    err = assertEqual(s.backdrop, "0x00000080", "50% backdrop")
    if err <> "" then return err
    err = assertEqual(s.bottom, 900, "higher")
    if err <> "" then return err
    if not s.upper then return "small caps upper-cases"
    return assertEqual(s.color, "0xFFFF00FF", "yellow")
end function

function stylePrefs(style as string) as object
    return { subtitleStyle: style, subtitleTextSize: "Medium", subtitleTextColor: "White", subtitleOutlineColor: "Black", subtitleBackdropOpacity: "75%", subtitlePosition: "Bottom bar", subtitleFont: "Default" }
end function

function test_subtitle_style_kinds() as string
    s = playerSubtitleStyle(stylePrefs("Box"))
    err = assertEqual(s.box, "fit", "default fits the text")
    if err <> "" then return err
    err = assertEqual(s.edges.count(), 8, "default outlines")
    if err <> "" then return err
    err = assertEqual(playerSubtitleStyle(stylePrefs("Bar")).box, "bar", "bar")
    if err <> "" then return err
    s = playerSubtitleStyle(stylePrefs("Outline"))
    err = assertEqual(s.box, "none", "outline has no box")
    if err <> "" then return err
    err = assertEqual(s.edges.count(), 8, "outline edges")
    if err <> "" then return err
    s = playerSubtitleStyle(stylePrefs("Shadow"))
    err = assertEqual(s.box, "none", "shadow has no box")
    if err <> "" then return err
    err = assertEqual(s.edges.count(), 1, "one shadow copy")
    if err <> "" then return err
    if s.edges[0][0] <= 0 or s.edges[0][1] <= 0 then return "shadow falls down and right"
    return assertEqual(playerSubtitleStyle(stylePrefs("Unknown")).box, "fit", "unknown falls back")
end function

function test_subtitle_delay_label() as string
    err = assertEqual(playerDelayLabel(0.25), "+0.25 s", "positive")
    if err <> "" then return err
    err = assertEqual(playerDelayLabel(-1.5), "-1.5 s", "negative")
    if err <> "" then return err
    err = assertEqual(playerDelayLabel(-600), "-600 s", "the limit")
    if err <> "" then return err
    err = assertEqual(playerDelayLabel(125.25), "+125.25 s", "minutes of quarter steps")
    if err <> "" then return err
    return assertEqual(playerDelayLabel(0), "0 s", "zero")
end function

function test_subtitle_delay_steps_by_key() as string
    cases = [
        [0, "right", 0.25], [0, "left", -0.25], [0, "fastforward", 5], [0, "rewind", -5],
        [598, "fastforward", 600], [-599.75, "left", -600], [-600, "rewind", -600],
        [1.5, "OK", 1.5], [1.5, "up", 1.5]
    ]
    for each c in cases
        err = assertEqual(playerSyncStep(c[0], c[1]), c[2], Str(c[0]).Trim() + " " + c[1])
        if err <> "" then return err
    end for
    sync = 0
    for i = 1 to 403
        sync = playerSyncStep(sync, "right")
    end for
    return assertEqual(sync, 100.75, "403 quarter steps stay exact")
end function

function test_end_kind_tells_drops_from_real_ends() as string
    err = assertEqual(playerEndKind("finished", 1, 1400), "failed", "refused at start")
    if err <> "" then return err
    err = assertEqual(playerEndKind("finished", 247, 1420), "dropped", "debrid link closed mid-episode")
    if err <> "" then return err
    err = assertEqual(playerEndKind("finished", 1415, 1420), "ended", "real end")
    if err <> "" then return err
    err = assertEqual(playerEndKind("finished", 600, 0), "ended", "unknown duration")
    if err <> "" then return err
    err = assertEqual(playerEndKind("error", 5, 1420), "failed", "error before playback got going")
    if err <> "" then return err
    return assertEqual(playerEndKind("error", 300, 1420), "dropped", "error mid-episode")
end function

function test_title_subtitle_choice_wins() as string
    base = { mode: "Default language", enabled: false, language: "English", last: "off" }
    opts = playerSubtitleOptions([{ lang: "spa", url: "a" }, { lang: "eng", url: "b" }])
    err = assertEqual(playerPickSubtitle(opts, playerTitleSubtitlePrefs(base, invalid)), -1, "no choice keeps defaults")
    if err <> "" then return err
    err = assertEqual(playerPickSubtitle(opts, playerTitleSubtitlePrefs(base, "spa")), 0, "remembered language")
    if err <> "" then return err
    on = { mode: "Default language", enabled: true, language: "English", last: "off" }
    return assertEqual(playerPickSubtitle(opts, playerTitleSubtitlePrefs(on, "off")), -1, "remembered off")
end function

function test_embedded_subtitles_come_first_without_duplicates() as string
    addon = playerSubtitleOptions([{ lang: "eng", url: "http://subs/a.srt", addon: "Subs" }])
    tracks = [
        { Language: "eng", TrackName: "webvtt/1", Description: "" },
        { Language: "jpn", TrackName: "webvtt/2", Description: "Signs & Songs" },
        { Language: "eng", TrackName: "http://subs/a.srt", Description: "English 1 | Subs" },
        { Language: "", TrackName: "", Description: "" }
    ]
    opts = playerMergeSubtitleTracks(addon, tracks, "In video")
    err = assertEqual(opts.count(), 3, "native echo of an add-on track and nameless tracks are skipped")
    if err <> "" then return err
    err = assertEqual(opts[0].label, "English 1 | In video", "embedded label")
    if err <> "" then return err
    err = assertEqual(opts[0].track, "webvtt/1", "embedded track name")
    if err <> "" then return err
    err = assertEqual(opts[1].label, "Japanese 1 | Signs & Songs", "description beats the generic label")
    if err <> "" then return err
    err = assertEqual(opts[2].url, "http://subs/a.srt", "add-on track kept after embedded")
    if err <> "" then return err
    err = assertEqual(opts[2].label, "English 1 | Subs", "add-on label unchanged")
    if err <> "" then return err
    again = playerMergeSubtitleTracks(opts, tracks, "In video")
    err = assertEqual(again.count(), 3, "merging the same tracks twice adds nothing")
    if err <> "" then return err
    err = assertEqual(playerPickSubtitle(opts, { mode: "Default language", enabled: true, language: "English", last: "off" }), 0, "embedded preferred for the default language")
    if err <> "" then return err
    custom = playerMergeSubtitleTracks(addon, tracks, "In video", false)
    err = assertEqual(custom[0].url, "http://subs/a.srt", "custom renderer keeps add-on tracks first")
    if err <> "" then return err
    return assertEqual(custom.count(), 3, "same tracks either way")
end function

function test_two_letter_language_codes() as string
    err = assertEqual(playerLanguageName("en"), "English", "en")
    if err <> "" then return err
    return assertEqual(playerLanguageName("ja"), "Japanese", "ja")
end function

function test_unexpected_jump_back_is_detected() as string
    err = assertEqual(playerUnexpectedJump(900, 120, false), true, "player restarted from the old resume point")
    if err <> "" then return err
    err = assertEqual(playerUnexpectedJump(900, 2, false), true, "reconnect reports 0-ish before playStart applies")
    if err <> "" then return err
    err = assertEqual(playerUnexpectedJump(900, 120, true), false, "user seek back")
    if err <> "" then return err
    err = assertEqual(playerUnexpectedJump(900, 895, false), false, "small drift")
    if err <> "" then return err
    err = assertEqual(playerUnexpectedJump(900, 1500, false), false, "forward")
    if err <> "" then return err
    err = assertEqual(playerUnexpectedJump(900, 120, false, 3), false, "gave up after three corrective seeks")
    if err <> "" then return err
    return assertEqual(playerUnexpectedJump(0, 0.5, false), false, "start of a fresh title")
end function

function test_listed_runtime_ends_a_title_with_a_wrong_duration() as string
    ' Roku reported 40 min for a 24 min anime episode; its real end looked like a drop.
    err = assertEqual(playerEndKind("finished", 1400, 2400, 1440), "ended", "real end inside the listed runtime")
    if err <> "" then return err
    err = assertEqual(playerEndKind("finished", 600, 2400, 1440), "dropped", "mid-episode drop still reconnects")
    if err <> "" then return err
    err = assertEqual(playerEndKind("error", 1420, 2400, 1440), "ended", "error in the credits")
    if err <> "" then return err
    return assertEqual(playerEndKind("finished", 1, 2400, 1440), "failed", "refused at start")
end function

function test_runtime_seconds() as string
    err = assertEqual(playerRuntimeSeconds("24 min"), 1440, "minutes")
    if err <> "" then return err
    err = assertEqual(playerRuntimeSeconds("1h 30min"), 5400, "hours and minutes")
    if err <> "" then return err
    err = assertEqual(playerRuntimeSeconds("2h"), 7200, "hours")
    if err <> "" then return err
    err = assertEqual(playerRuntimeSeconds("45"), 2700, "bare number is minutes")
    if err <> "" then return err
    return assertEqual(playerRuntimeSeconds(""), 0, "unknown")
end function

function test_reconnect_that_ends_at_once_is_the_real_end() as string
    err = assertEqual(playerReconnectHitEnd(1400, 1404, true), true, "played a few seconds and ended")
    if err <> "" then return err
    err = assertEqual(playerReconnectHitEnd(1400, 1400, false), false, "refused without playing")
    if err <> "" then return err
    return assertEqual(playerReconnectHitEnd(1400, 1700, true), false, "played on, then dropped again")
end function

function test_live_streams_never_end() as string
    err = assertEqual(playerEndKind("finished", 0, 0, 0, true), "failed", "never played")
    if err <> "" then return err
    err = assertEqual(playerEndKind("finished", 600, 0, 0, true), "dropped", "a live stream that stops is reconnected")
    if err <> "" then return err
    return assertEqual(playerEndKind("error", 40, 0, 0, true), "dropped", "error after playing")
end function

function test_up_next_shows_in_the_last_ten_seconds() as string
    err = assertEqual(playerUpNextRemaining(1410, 1420, 0), 10.0, "remaining")
    if err <> "" then return err
    if not playerShowsUpNext(playerUpNextRemaining(1410, 1420, 0)) then return "10 s left shows the card"
    if playerShowsUpNext(playerUpNextRemaining(1400, 1420, 0)) then return "20 s left is too early"
    if playerShowsUpNext(playerUpNextRemaining(600, 0, 0)) then return "unknown duration waits for the end"
    ' Roku said 40 min for a 24 min episode: its end is unknown, never early.
    err = assertEqual(playerUpNextRemaining(2390, 2400, 1440), -1.0, "misreported duration")
    if err <> "" then return err
    return assertEqual(playerUpNextRemaining(1490, 1500, 1440), 10.0, "duration near the listed runtime is trusted")
end function

function test_up_next_count_rounds_up() as string
    err = assertEqual(playerUpNextCount(9.2), 10, "9.2 s")
    if err <> "" then return err
    err = assertEqual(playerUpNextCount(0.3), 1, "never shows 0 before the end")
    if err <> "" then return err
    return assertEqual(playerUpNextCount(14), 10, "capped")
end function

function test_audio_codec_from_labels() as string
    cases = [
        ["eng | English | Dolby TrueHD Atmos 7.1", "mat"],
        ["eng | DTS-HD MA 5.1", "dts"],
        ["eng | DDP 5.1 Atmos", "eac3"],
        ["Movie.2160p.E-AC-3.mkv", "eac3"],
        ["spa | AC3 5.1", "ac3"],
        ["eng | AAC Stereo", "aac"],
        ["eng | English", ""]
    ]
    for each c in cases
        err = assertEqual(playerAudioCodec(c[0]), c[1], c[0])
        if err <> "" then return err
    end for
    return assertEqual(playerAudioCodec(invalid), "", "invalid")
end function

function test_fallback_audio_prefers_same_language_playable_track() as string
    labels = ["eng | TrueHD 7.1", "spa | AC3 5.1", "eng | AC3 5.1", "eng | Commentary"]
    blocked = { dts: true, mat: true }
    err = assertEqual(playerFallbackAudio(labels, 0, blocked, {}), 2, "english ac3")
    if err <> "" then return err
    err = assertEqual(playerFallbackAudio(labels, 0, blocked, { "2": true }), 3, "english, codec unnamed")
    if err <> "" then return err
    return assertEqual(playerFallbackAudio(labels, 0, blocked, { "2": true, "3": true }), 1, "other language")
end function

function test_fallback_audio_none_left() as string
    labels = ["eng | DTS-HD MA 5.1", "eng | TrueHD 7.1"]
    err = assertEqual(playerFallbackAudio(labels, 0, { dts: true, mat: true }, {}), -1, "only blocked codecs")
    if err <> "" then return err
    err = assertEqual(playerFallbackAudio(["eng"], 0, { dts: true }, {}), -1, "single track")
    if err <> "" then return err
    return assertEqual(playerFallbackAudio(labels, 0, {}, {}), 1, "nothing blocked still finds another track")
end function
