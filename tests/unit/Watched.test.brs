' Stremio watched-episode bitfields (docs/parity.md sections 3 and 6). Vectors
' were produced with Node's zlib.deflateSync, so they exercise stored, fixed,
' and dynamic Huffman blocks as real Stremio data does.

function sumOf(list as object) as integer
    total = 0
    for each v in list
        total += v
    end for
    return total
end function

function test_decode_fixed_huffman_small() as string
    w = watchedDecode("tt1:1:5:20:eJxTZ+AAAACAADA=")
    if w = invalid then return "decode returned invalid"
    err = assertEqual(w.sid, "tt1", "sid")
    if err <> "" then return err
    err = assertEqual(FormatJson(w.watched), "[0,1,2,5,19]", "indices")
    if err <> "" then return err
    return assertEqual(w.count, 20, "count")
end function

function test_decode_fixed_huffman_with_backrefs() as string
    w = watchedDecode("tt2:3:4:600:eJz7/x8HmKTiSSICAM29KY4=")
    err = assertEqual(w.watched.count(), 333, "count")
    if err <> "" then return err
    return assertEqual(w.watched[332], 597, "last")
end function

function test_decode_stored_block() as string
    b64 = "eJwBcQCO//fOEyUQBILpSH4qwot2hiYVriZCVQAIiBSCkwIZVsjAdCYk5lhM2bMpaNlH7LMCcQ8fjTlgmXgS2JVSzQQkqDKivtAQQxReILsUAuCADJN1GYCLJY7MGgZyCpkQUDAwRnqIFqXeyQS2ooWfIssxxCwF+rks2Q=="
    w = watchedDecode("tt3:1:1:900:" + b64)
    err = assertEqual(w.watched.count(), 363, "count")
    if err <> "" then return err
    err = assertEqual(FormatJson([w.watched[0], w.watched[3], w.watched[7]]), "[0,4,9]", "samples")
    if err <> "" then return err
    return assertEqual(w.watched[362], 898, "last")
end function

function test_decode_dynamic_huffman() as string
    b64 = "eJxtjLERwjAMRV9MCh1VjgkYxQV7MEpSZisPQsEGpHQRwieynQp0vucn+0tSkuRY1OSuZcyl0WfHOEpbOVr1W/tbC6wvFc9/UsqpSapbnzrgV5Yeeh+JdZsw4wKhB3Bcz250gBGJ1BqY/DfQY95PgYHgZk6bgVMNDjeI1ua6ni8QjpO6"
    w = watchedDecode("tt4:2:9:2000:" + b64)
    err = assertEqual(w.watched.count(), 1201, "count")
    if err <> "" then return err
    err = assertEqual(sumOf(w.watched), 759181, "index sum")
    if err <> "" then return err
    return assertEqual(w.watched[1200], 1986, "last")
end function

function test_round_trip() as string
    encoded = watchedEncode("tt9", 2, 3, 40, [0, 7, 8, 39, 55, -1])
    w = watchedDecode(encoded)
    err = assertEqual(FormatJson(w.watched), "[0,7,8,39]", "out-of-range indices dropped")
    if err <> "" then return err
    err = assertEqual(w.season, 2, "season")
    if err <> "" then return err
    return assertEqual(w.episode, 3, "episode")
end function

function test_sid_with_colons() as string
    encoded = watchedEncode("kitsu:1234", 1, 2, 12, [3])
    w = watchedDecode(encoded)
    err = assertEqual(w.sid, "kitsu:1234", "sid")
    if err <> "" then return err
    return assertEqual(FormatJson(w.watched), "[3]", "indices")
end function

function test_malformed_input() as string
    if watchedDecode("tt1:1:2") <> invalid then return "too few parts should be invalid"
    if watchedDecode("") <> invalid then return "empty should be invalid"
    w = watchedDecode("tt1:1:1:8:!!!")
    if w = invalid then return "bad base64 should decode to nothing watched, not invalid"
    return assertEqual(w.watched.count(), 0, "nothing watched")
end function
