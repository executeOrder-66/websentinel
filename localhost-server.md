# Restarting the WebSentinel fixture server

1. **Open Terminal.** Press Cmd+Space, type `Terminal`, and press Return.

2. **Go to the project folder:**

   ```
   cd /Users/udayanshakya/websentinel
   ```

3. **Check that nothing else is using port 8000:**

   ```
   lsof -nP -iTCP:8000 -sTCP:LISTEN
   ```

   - If nothing prints, go to step 4.
   - If a line prints, note the number in its PID column and stop that
     process with `kill <PID>`, for example `kill 3822`.

4. **Start the server:**

   ```
   python3 -m http.server 8000 --bind 127.0.0.1 --directory tests/fixtures
   ```

   It should print `Serving HTTP on 127.0.0.1 port 8000 ...`. Leave this
   window open: the server runs only while it's open, and it prints a line for
   every request.

5. **Open the fixture in Brave:** go to
   `http://localhost:8000/blocked-sites-page.html`. If the page was already
   open, press Cmd+R to reload it.

6. **Stop it when you're done:** click the Terminal window and press Ctrl+C.

The `*.localhost` addresses the blocked-sites steps use, such as
`notblocked.localhost:8000`, are served by this same server.
