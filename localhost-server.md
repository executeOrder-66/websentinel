# Restarting the WebSentinel fixture server

1. **Open Terminal.** Press Cmd+Space, type `Terminal`, and press Return.

2. **Go to the project folder:**

   ```
   cd /Users/udayanshakya/websentinel
   ```

3. **Check that nothing else is using port 8000 or 8001:**

   ```
   lsof -nP -iTCP:8000 -iTCP:8001 -sTCP:LISTEN
   ```

   - If nothing prints, go to step 4.
   - If a line prints, note the number in its PID column and stop that
     process with `kill <PID>`, for example `kill 3822`. An older
     `python3 -m http.server` left running shows up here too.

4. **Start the server:**

   ```
   node tests/serve.js
   ```

   It should print `Serving tests/fixtures/ on http://localhost:8000/ and
   http://localhost:8001/, to this machine only.` Leave this window open: the
   server runs only while it's open, and it prints a line for every request,
   with its port, its `Host` and its status. If it prints `Couldn't start`,
   go back to step 3.

5. **Open the fixture in Brave:** go to
   `http://localhost:8000/blocked-sites-page.html`. If the page was already
   open, press Cmd+R to reload it.

6. **Stop it when you're done:** click the Terminal window and press Ctrl+C.

The `*.localhost` addresses the blocked-sites steps use, such as
`notblocked.localhost:8000`, are served by this same server, and so is port
8001, a second origin. It answers only `localhost`, `127.0.0.1` and
`*.localhost` names; any other name gets `403` (decision 0018 §3).

A server that was already running when `tests/serve.js` changed keeps its old
code until it's restarted (steps 3 and 4). The frames fixture's download
names, such as `/lab/lab-report.pdf.exe`, are new in step 5 of decision 0018:
an older server answers them with `404`. To check, run
`curl -s -o /dev/null -w "%{http_code} %{content_type}\n" http://localhost:8000/lab/lab-report.pdf.exe`:
it should print `200 application/x-msdownload`.
