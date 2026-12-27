set -eu
L=deps/usr/lib/$(gcc -print-multiarch)
WS=-lwslay
if [ -f "$L/wslay.o" ]; then WS="$L/wslay.o"; fi
gcc -O2 -std=c11 -D_GNU_SOURCE -Wall -Wextra -Ideps/usr/include -Ideps/usr/include/$(gcc -print-multiarch) -static server.c -L"$L" "$WS" -levent_openssl -levent -lsqlite3 -lssl -lcrypto -pthread -ldl -lm -o yunjian.new
mv yunjian.new yunjian
