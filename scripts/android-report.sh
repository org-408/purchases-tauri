#!/usr/bin/env bash
# Prints the tester's last report from logcat (the app logs it in chunks under the tag purchase-tester)
set -euo pipefail
adb logcat -d -s purchase-tester:I -v raw | awk '/^000 /{buf=""} /^[0-9][0-9][0-9] /{buf=buf substr($0,5)} END{print buf}'
