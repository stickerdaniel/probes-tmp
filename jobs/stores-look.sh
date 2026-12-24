mkdir probe
cp "$PROBE/heads/look.ts" "$PROBE/heads/fault.c" probe/
gcc -O1 -shared -fPIC -fno-builtin -o probe/fault.so probe/fault.c
for s in torn logged closed; do STATES=$s STEP=3 LD_PRELOAD=$PWD/probe/fault.so bun probe/look.ts > $TEMP/$s.txt 2> $TEMP/$s.err & done
wait
cat $TEMP/torn.txt $TEMP/logged.txt $TEMP/closed.txt
tail -3 $TEMP/*.err
[ "$(cat $TEMP/{torn,logged,closed}.txt | grep -c "^wrong answers 0$")" = 3 ]
