' Stremio watched-episode bitfields (docs/parity.md sections 3 and 6, D30).
' `{anchor video id}:{anchor length}:{base64 zlib bitfield}`. Vectors
' were produced with Node's zlib.deflateSync, so they exercise stored, fixed,
' and dynamic Huffman blocks as real Stremio data does.

function sumOf(list as object) as integer
    total = 0
    for each v in list
        total += v
    end for
    return total
end function

function test_parse_fixed_huffman_small() as string
    w = watchedParse("tt1:1:5:20:eJxTZ+AAAACAADA=")
    if w = invalid then return "parse returned invalid"
    err = assertEqual(w.anchor, "tt1:1:5", "anchor keeps the colons of the video id")
    if err <> "" then return err
    err = assertEqual(w.length, 20, "anchor length")
    if err <> "" then return err
    return assertEqual(FormatJson(watchedBitsSet(w, 20)), "[0,1,2,5,19]", "indices")
end function

function test_parse_fixed_huffman_with_backrefs() as string
    w = watchedParse("tt2:3:4:600:eJz7/x8HmKTiSSICAM29KY4=")
    bits = watchedBitsSet(w, 600)
    err = assertEqual(bits.count(), 333, "count")
    if err <> "" then return err
    return assertEqual(bits[332], 597, "last")
end function

function test_parse_stored_block() as string
    b64 = "eJwBcQCO//fOEyUQBILpSH4qwot2hiYVriZCVQAIiBSCkwIZVsjAdCYk5lhM2bMpaNlH7LMCcQ8fjTlgmXgS2JVSzQQkqDKivtAQQxReILsUAuCADJN1GYCLJY7MGgZyCpkQUDAwRnqIFqXeyQS2ooWfIssxxCwF+rks2Q=="
    bits = watchedBitsSet(watchedParse("tt3:1:1:900:" + b64), 900)
    err = assertEqual(bits.count(), 363, "count")
    if err <> "" then return err
    err = assertEqual(FormatJson([bits[0], bits[3], bits[7]]), "[0,4,9]", "samples")
    if err <> "" then return err
    return assertEqual(bits[362], 898, "last")
end function

function test_parse_dynamic_huffman() as string
    b64 = "eJxtjLERwjAMRV9MCh1VjgkYxQV7MEpSZisPQsEGpHQRwieynQp0vucn+0tSkuRY1OSuZcyl0WfHOEpbOVr1W/tbC6wvFc9/UsqpSapbnzrgV5Yeeh+JdZsw4wKhB3Bcz250gBGJ1BqY/DfQY95PgYHgZk6bgVMNDjeI1ua6ni8QjpO6"
    bits = watchedBitsSet(watchedParse("tt4:2:9:2000:" + b64), 2000)
    err = assertEqual(bits.count(), 1201, "count")
    if err <> "" then return err
    err = assertEqual(sumOf(bits), 759181, "index sum")
    if err <> "" then return err
    return assertEqual(bits[1200], 1986, "last")
end function

function test_malformed_input() as string
    if watchedParse("tt1234567") <> invalid then return "a bare id is what Stremio rejects (Not enough components)"
    if watchedParse("tt1:x:abc") <> invalid then return "non-numeric length"
    if watchedParse("") <> invalid then return "empty"
    w = watchedParse("tt1:1:1:8:!!!")
    if w = invalid then return "bad base64 should parse to nothing watched, not invalid"
    return assertEqual(watchedBitsSet(w, 8).count(), 0, "nothing watched")
end function

function idsOf(prefix as string, n as integer) as object
    out = []
    for i = 1 to n
        out.push(prefix + StrI(i).Trim())
    end for
    return out
end function

function test_encode_anchors_on_highest_watched_video() as string
    ids = idsOf("tt9:1:", 24)
    value = watchedEncode(ids, { "tt9:1:1": true })
    w = watchedParse(value)
    err = assertEqual(w.anchor, "tt9:1:1", "anchor is the last watched video")
    if err <> "" then return err
    err = assertEqual(w.length, 1, "anchor length is its index + 1, not the video count")
    if err <> "" then return err
    w = watchedParse(watchedEncode(ids, { "tt9:1:3": true, "tt9:1:7": true }))
    err = assertEqual(w.anchor + " " + StrI(w.length).Trim(), "tt9:1:7 7", "highest of several")
    if err <> "" then return err
    w = watchedParse(watchedEncode(ids, {}))
    return assertEqual(w.anchor + " " + StrI(w.length).Trim(), "tt9:1:1 1", "nothing watched anchors on the first video, as Stremio does")
end function

function test_ids_round_trip_and_follow_new_episodes() as string
    ids = idsOf("s:1:", 10)
    value = watchedEncode(ids, { "s:1:2": true, "s:1:5": true })
    got = watchedIds(value, ids)
    if got.count() <> 2 or not got.DoesExist("s:1:2") or not got.DoesExist("s:1:5") then return "round trip: " + FormatJson(got)
    ' Specials added later sort before season 1: the anchor shifts the bits.
    longer = ["s:0:1", "s:0:2"]
    longer.append(ids)
    got = watchedIds(value, longer)
    if got.count() <> 2 or not got.DoesExist("s:1:2") or not got.DoesExist("s:1:5") then return "shifted list: " + FormatJson(got)
    return assertEqual(watchedIds(value, ["other:1"]).count(), 0, "anchor missing reads as nothing watched")
end function

function test_ids_read_stremio_values() as string
    ' Written by Stremio: anchor tt1:1:5 is index 4 (length 5), bits 0,1,2 set.
    value = "tt1:1:5:5:" + watchedEncodeBits([0, 1, 2], 5)
    got = watchedIds(value, idsOf("tt1:1:", 6))
    return assertEqual(got.count(), 3, "first three watched")
end function

function test_video_order_matches_stremio() as string
    videos = [
        { id: "b", season: 1, episode: 2 },
        { id: "late", season: 1, episode: 1, released: "2026-02-01T00:00:00.000Z" },
        { id: "a", season: 1, episode: 1, released: "2026-01-01T00:00:00Z" },
        { id: "sp", season: 0, episode: 1 },
        { id: "flat", title: "No series info" },
        { id: "half", season: 2 }
    ]
    return assertEqual(watchedVideoOrder(videos).join(","), "flat,half,sp,a,late,b", "no series info first, then season, episode, released")
end function
