e=0
SHARE=1/1 python3 -I "$PROBE/heads/open.py" || e=1
SHARE=1/1 python3 -I "$PROBE/heads/writes.py" || e=1
exit $e
