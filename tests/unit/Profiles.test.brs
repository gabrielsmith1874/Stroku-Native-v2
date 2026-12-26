function familyUser() as object
    return ParseJson("{""_id"":""aa0"",""avatar"":"""",""premiumPrefs"":{""userProfiles"":{""cc2"":{""name"":""Kids"",""canManageAddons"":false,""avatar"":3},""bb1"":{""name"":""Sam"",""hasPin"":true,""gravatar"":""bad""},""aa0"":{""name"":""Alex""},""dd3"":{""name"":""Old"",""locked"":true}}}}")
end function

function test_profiles_list_main_first() as string
    list = profilesFromUser(familyUser())
    out = []
    for each p in list
        out.push(p.name)
    end for
    err = assertEqual(out.join(","), "Alex,Sam,Kids,Old", "main first, then by id")
    if err <> "" then return err
    if not list[0].isMain or list[1].isMain then return "only the account's own profile is main"
    if list[0].hasPin or not list[1].hasPin then return "hasPin"
    if not list[0].manageAddons or list[2].manageAddons then return "add-on rights default to allowed"
    if not list[3].locked then return "locked"
    err = assertEqual(list[2].avatar, "https://www.stremio.com/images/avatars/avatar-3.png", "numbered picture")
    if err <> "" then return err
    return assertEqual(list[1].avatar, "", "a damaged gravatar hash is no picture")
end function

function test_profiles_main_comes_from_parent() as string
    user = familyUser()
    user["parent_id"] = "bb1"
    return assertEqual(profilesFromUser(user)[0].name, "Sam", "parent_id names the main profile")
end function

function test_profiles_absent() as string
    err = assertEqual(profilesFromUser(invalid).count(), 0, "no user")
    if err <> "" then return err
    err = assertEqual(profilesFromUser(ParseJson("{""_id"":""a"",""premiumPrefs"":null}")).count(), 0, "null prefs")
    if err <> "" then return err
    return assertEqual(profilesFromUser(ParseJson("{""_id"":""a"",""premiumPrefs"":{""userProfiles"":null}}")).count(), 0, "null list")
end function

function test_reconcile_prompts() as string
    list = profilesFromUser(familyUser())
    r = profileReconcile(list, {}, "aa0")
    err = assertEqual(r.prompt + " " + r.profile.name, "choose Alex", "first time offers the picker")
    if err <> "" then return err
    r = profileReconcile(list, {}, "bb1")
    err = assertEqual(r.prompt, "required", "a linked profile with a PIN must be opened")
    if err <> "" then return err
    r = profileReconcile(list, list[2], "aa0")
    err = assertEqual(r.prompt, "", "a known profile asks nothing")
    if err <> "" then return err
    r = profileReconcile(list, { id: "gone", name: "Gone" }, "aa0")
    err = assertEqual(r.prompt, "required", "a deleted profile")
    if err <> "" then return err
    r = profileReconcile(list, { id: "bb1", hasPin: false }, "aa0")
    err = assertEqual(r.prompt, "required", "a PIN added since")
    if err <> "" then return err
    r = profileReconcile([list[0]], {}, "aa0")
    err = assertEqual(r.prompt, "", "a single profile needs no picker")
    if err <> "" then return err
    r = profileReconcile([], {}, "aa0")
    return assertEqual(r.prompt, "", "no profiles")
end function

function test_auth_answers() as string
    r = profileAuthResult(ParseJson("{""result"":{""authKey"":""k"",""user"":{}}}"))
    err = assertEqual(r.key, "k", "key")
    if err <> "" then return err
    r = profileAuthResult(ParseJson("{""error"":{""code"":54,""message"":""Incorrect PIN.""}}"))
    if not r.wrongPin or r.key <> "" then return "code 54 is a wrong PIN"
    r = profileAuthResult(ParseJson("{""error"":{""code"":1,""message"":""Session does not exist""}}"))
    if r.wrongPin then return "other errors are not a wrong PIN"
    err = assertEqual(r.message, "Session does not exist", "message")
    if err <> "" then return err
    return assertEqual(profileAuthResult(invalid).key, "", "no answer")
end function

function test_restricted_profiles() as string
    list = profilesFromUser(familyUser())
    if profileIsRestricted({}) then return "no profile is not restricted"
    if profileIsRestricted(list[0]) then return "main"
    if not profileIsRestricted(list[2]) then return "kids"
    return ""
end function
