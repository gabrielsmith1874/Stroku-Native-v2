function test_isTrue_handles_invalid_and_non_booleans() as string
    if kitIsTrue(invalid) then return "invalid read as true"
    if kitIsTrue("true") then return "string read as true"
    if kitIsTrue(1) then return "integer read as true"
    if not kitIsTrue(true) then return "true read as false"
    return ""
end function

function test_color_alpha_split() as string
    err = assertEqual(kitColorOpaque("0x7C5CFF33"), "0x7C5CFFFF", "opaque color")
    if err <> "" then return err
    a = kitColorAlpha("0x7C5CFF33")
    if Abs(a - 0.2) > 0.001 then return "alpha: expected 0.2, got " + Str(a)
    return assertEqual(kitColorAlpha("0x7C5CFF"), 1.0, "short color alpha")
end function

function test_fit_radius_caps_at_half_box() as string
    radii = [0, 4, 8, 12, 16, 20, 24, 26, 32]
    err = assertEqual(kitFitRadius(16, 300, 300, radii), 16, "fits")
    if err <> "" then return err
    err = assertEqual(kitFitRadius(999, 300, 40, radii), 20, "pill of height 40")
    if err <> "" then return err
    err = assertEqual(kitFitRadius(13, 300, 300, radii), 12, "never above request")
    if err <> "" then return err
    return assertEqual(kitFitRadius(4, 600, 8, radii), 0, "bars thinner than a 9-patch draw flat")
end function

function test_shape_uris_follow_device_resolution() as string
    m.kitShapeDir = invalid
    fhd = CreateObject("roDeviceInfo").GetUIResolution().name = "FHD"
    expected = "pkg:/images/kit/shape/"
    if not fhd then expected += "hd/"
    err = assertEqual(kitShapeUri("fill", 12), expected + "fill-12.9.png", "fill")
    if err <> "" then return err
    return assertEqual(kitRingUri(16, 2), expected + "ring-16-2.9.png", "ring")
end function

function test_cache_round_trip() as string
    key = "https://addon.example/abc123secret/catalog/movie/top.json"
    if kitCacheRead("never stored") <> "" then return "missing key returned a value"
    kitCacheWrite(key, FormatJson([{ id: "tt1", title: "Amélie" }]))
    got = ParseJson(kitCacheRead(key))
    err = assertEqual(got[0].title, "Amélie", "non-ASCII title survives")
    if err <> "" then return err
    return assertEqual(Instr(1, kitCachePath(key), "secret"), 0, "file name never carries the key")
end function
