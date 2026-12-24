git apply ../probe/p/449.patch || exit 1
python3 - <<'P'
p='crates/sosie-core/src/paint/emoji.rs'; s=open(p).read(); a='(texel(x.near, y.near), left * above),'; assert s.count(a)==1
open(p,'w').write(s.replace(a,'(texel(x.near, y.near), 256 - 16 * (right + below) + right * below),'))
P
echo "== old formula, debug"; cargo test --locked -p sosie-core --lib emoji 2>&1 | grep -E "^test |panicked|overflow"
sed -i "s/256 - 16 \* (right + below) + right \* below/left * above/" crates/sosie-core/src/paint/emoji.rs; python3 - <<'P'
p='crates/sosie-core/src/paint/emoji.rs'; s=open(p).read()
if 'left * above' in s:
    open(p,'w').write(s.replace('(texel(x.near, y.far), left * below),','(texel(x.near, y.far), left * above),'))
P
echo "== wrong weight, debug"; cargo test --locked -p sosie-core --lib emoji 2>&1 | grep -E "^test |panicked"; true
