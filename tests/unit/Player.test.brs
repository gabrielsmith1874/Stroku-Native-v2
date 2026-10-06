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
