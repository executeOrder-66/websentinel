# Beacon control

This file is the control for the page scan report fixture's beacon check
(tests/fixtures/scan-report-page.html). Its image is not escaped, so a
Markdown preview that loads `http` images requests it from the fixture
server, and the server's log shows `GET /beacon-control.png`. The file
doesn't exist, so the log line ends in 404. That shows the check can fail.

![control](http://localhost:8000/beacon-control.png)
