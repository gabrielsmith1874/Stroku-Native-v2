function crlf() as string
    return Chr(13) + Chr(10)
end function

function postOf(body as string) as string
    return "POST /configure HTTP/1.1" + crlf() + "Host: roku" + crlf() + "Content-Length: " + StrI(Len(body)).Trim() + crlf() + crlf() + body
end function

function test_complete_needs_full_body() as string
    full = postOf("manifest=abc")
    if not setupIsComplete(full) then return "full request"
    if setupIsComplete(Left(full, Len(full) - 2)) then return "truncated body"
    if setupIsComplete("GET / HTTP/1.1" + crlf()) then return "no header end"
    return ""
end function

function test_get_serves_form() as string
    r = setupRoute("GET / HTTP/1.1" + crlf() + crlf())
    err = assertEqual(r.status, 200, "status")
    if err <> "" then return err
    if Instr(1, r.page, "name='manifest'") = 0 then return "form field missing"
    return ""
end function

function test_post_valid_manifest() as string
    r = setupRoute(postOf("manifest=https%3A%2F%2Ftorrentio.strem.fun%2Fa%7Cb%2Fmanifest.json"))
    err = assertEqual(r.status, 200, "status")
    if err <> "" then return err
    return assertEqual(r.manifest, "https://torrentio.strem.fun/a|b/manifest.json", "decoded url")
end function

function test_post_rejects_bad_urls() as string
    err = assertEqual(setupRoute(postOf("manifest=")).status, 400, "empty")
    if err <> "" then return err
    err = assertEqual(setupRoute(postOf("manifest=http%3A%2F%2Fx%2Fmanifest.json")).manifest, "", "http")
    if err <> "" then return err
    return assertEqual(setupRoute("PUT / HTTP/1.1" + crlf() + crlf()).status, 405, "method")
end function

function serverPostOf(body as string) as string
    return "POST /server HTTP/1.1" + crlf() + "Host: roku" + crlf() + "Content-Length: " + StrI(Len(body)).Trim() + crlf() + crlf() + body
end function

function test_post_server_from_the_phone_app() as string
    r = setupRoute(serverPostOf("server=http%3A%2F%2F10.0.0.5%3A11470"))
    err = assertEqual(r.status, 200, "status")
    if err <> "" then return err
    err = assertEqual(r.server, "http://10.0.0.5:11470", "server address")
    if err <> "" then return err
    err = assertEqual(r.manifest, "", "not an add-on install")
    if err <> "" then return err
    return assertEqual(setupRoute(serverPostOf("server=ftp%3A%2F%2Fx")).status, 400, "bad address")
end function
