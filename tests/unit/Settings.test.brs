function settingsCtx(signedIn as boolean) as object
    return { prefs: prefsDefaults(), signedIn: signedIn, version: "2.0.1", build: "dev", development: true, display: "1920x1080" }
end function

function rowIds(rows as object) as string
    ids = []
    for each r in rows
        if r.kind <> "header" then ids.push(r.id)
    end for
    return ids.join(",")
end function

function test_general_rows_depend_on_sign_in() as string
    out = rowIds(settingsRows("general", settingsCtx(false)))
    err = assertEqual(out, "account,version,build,support,source,terms,privacy,coffee", "signed out")
    if err <> "" then return err
    out = rowIds(settingsRows("general", settingsCtx(true)))
    return assertEqual(out, "account,refreshLibrary,disconnect,version,build,support,source,terms,privacy,coffee", "signed in")
end function

function test_profile_row_needs_several_profiles() as string
    ctx = settingsCtx(true)
    ctx.profile = "Sam"
    rows = settingsRows("general", ctx)
    err = assertEqual(Left(rowIds(rows), 31), "account,profile,refreshLibrary,", "profile row")
    if err <> "" then return err
    return assertEqual(rows[2].value, "Sam", "shows the profile in use")
end function

function test_rows_carry_values_and_hints() as string
    rows = settingsRows("interface", settingsCtx(false))
    byId = {}
    for each r in rows
        if r.id <> invalid then byId[r.id] = r
    end for
    err = assertEqual(byId.language.value, "English", "language shows its own name")
    if err <> "" then return err
    err = assertEqual(byId.uiScale.value, "100%", "scale")
    if err <> "" then return err
    err = assertEqual(byId.blur.kind, "toggle", "blur is a switch")
    if err <> "" then return err
    err = assertEqual(byId.blur.on, true, "blur default on")
    if err <> "" then return err
    err = assertEqual(byId.continueWatching.kind, "toggle", "continue watching is a switch")
    if err <> "" then return err
    err = assertEqual(byId.continueWatching.on, true, "continue watching default on")
    if err <> "" then return err
    return assertEqual(byId.language.hint, kitTr("settings.interface.language.hint"), "hint")
end function

function test_choice_index_and_labels() as string
    c = settingsChoice("textSize")
    err = assertEqual(c.key, "subtitleTextSize", "pref key")
    if err <> "" then return err
    err = assertEqual(settingsChoiceIndex(c, "Large"), 2, "index")
    if err <> "" then return err
    err = assertEqual(settingsChoiceIndex(c, "Huge"), -1, "unknown value")
    if err <> "" then return err
    labels = settingsChoiceLabels(settingsChoice("language"))
    return assertEqual(labels[1], "Español", "languages in their own names")
end function

function test_every_choice_row_has_a_choice() as string
    for each tab in ["general", "interface", "player"]
        for each r in settingsRows(tab, settingsCtx(true))
            if r.kind = "value" and r.choice = true and settingsChoice(r.id) = invalid then return "no choice for " + r.id
        end for
    end for
    for each r in subtitleSettingsRows(prefsDefaults())
        if r.kind <> "toggle" and settingsChoice(r.id) = invalid then return "no choice for " + r.id
    end for
    return ""
end function

function test_scale_steps_and_bounds() as string
    err = assertEqual(settingsScaleStep(100, 1), 105, "up")
    if err <> "" then return err
    err = assertEqual(settingsScaleStep(110, 1), 110, "max")
    if err <> "" then return err
    return assertEqual(settingsScaleStep(70, -1), 70, "min")
end function

function test_autoplay_is_a_player_switch_on_by_default() as string
    rows = settingsRows("player", settingsCtx(false))
    for each r in rows
        if r.id = "autoplay"
            err = assertEqual(r.kind, "toggle", "switch")
            if err <> "" then return err
            return assertEqual(r.on, true, "on by default")
        end if
    end for
    return "no autoplay row"
end function

function test_torrent_wait_is_a_player_choice_of_minutes() as string
    for each r in settingsRows("player", settingsCtx(false))
        if r.id = "torrentWait"
            err = assertEqual(r.value, "2 minutes", "default")
            if err <> "" then return err
            return assertEqual(settingsChoiceLabels(settingsChoice("torrentWait")).join(","), "2 minutes,5 minutes,10 minutes", "choices")
        end if
    end for
    return "no torrentWait row"
end function
