function test_parses_srt_blocks_and_strips_tags() as string
    nl = Chr(10)
    text = "1" + nl + "00:00:01,000 --> 00:00:02,500" + nl + "<i>Hello</i> {\an8}there" + nl + "second &amp; line" + nl + nl + "2" + Chr(13) + nl + "00:01:00.000 --> 00:01:03.000 align:start" + nl + "Bye" + nl
    cues = srtParse(text)
    err = assertEqual(cues.count(), 2, "cue count")
    if err <> "" then return err
    err = assertEqual(cues[0].text, "Hello there" + nl + "second & line", "cleaned text")
    if err <> "" then return err
    err = assertEqual(cues[0].finish, 2.5, "finish")
    if err <> "" then return err
    return assertEqual(cues[1].start, 60.0, "start with settings")
end function

function test_webvtt_short_timestamps() as string
    nl = Chr(10)
    cues = srtParse("WEBVTT" + nl + nl + "00:05.000 --> 00:07.250" + nl + "Short")
    err = assertEqual(cues.count(), 1, "count")
    if err <> "" then return err
    return assertEqual(cues[0].finish, 7.25, "finish")
end function

function test_rejects_bad_cues() as string
    nl = Chr(10)
    cues = srtParse("1" + nl + "00:00:05,000 --> 00:00:04,000" + nl + "Backwards" + nl + nl + "no timing here" + nl + nl + "00:00:01,000 --> 00:00:02,000" + nl + "<b></b>")
    return assertEqual(cues.count(), 0, "all rejected")
end function

function test_text_at_applies_sync_offset() as string
    cues = [{ start: 10.0, finish: 12.0, text: "A" }]
    err = assertEqual(srtTextAt(cues, 11.0, 0), "A", "inside")
    if err <> "" then return err
    err = assertEqual(srtTextAt(cues, 11.0, 2.0), "", "offset moves cue later")
    if err <> "" then return err
    return assertEqual(srtTextAt(cues, 13.5, 2.0), "A", "offset match")
end function
