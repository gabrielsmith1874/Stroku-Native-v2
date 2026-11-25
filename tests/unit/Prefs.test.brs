function test_prefs_all_reads_stored_values() as string
    prefSet("interfaceLanguage", "Spanish")
    prefSet("subtitleBackdropOpacity", "Off")
    p = prefsAll()
    prefDelete("interfaceLanguage")
    prefDelete("subtitleBackdropOpacity")
    err = assertEqual(p.interfaceLanguage, "Spanish", "language")
    if err <> "" then return err
    err = assertEqual(p.subtitleBackdropOpacity, "Off", "backdrop")
    if err <> "" then return err
    return assertEqual(p.uiScalePercent, "100", "unset key keeps its default")
end function

function test_prefs_all_skips_keys_without_defaults() as string
    prefSet("unitTestOnlyKey", "x")
    p = prefsAll()
    prefDelete("unitTestOnlyKey")
    return assertEqual(p.DoesExist("unitTestOnlyKey"), false, "unknown key")
end function
