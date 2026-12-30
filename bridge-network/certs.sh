#!/bin/sh
# usage: certs.sh <new folder>; a throwaway CA and two leaf certificates for test names
set -e
mkdir "$1"; cd "$1"
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 2 -subj "/CN=probe ca" -keyout ca.key -out ca.pem 2>/dev/null
for n in one two; do
  openssl req -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -subj "/CN=$n.probe.example" -keyout $n.key -out $n.csr 2>/dev/null
  printf "subjectAltName=DNS:$n.probe.example\n" > $n.ext
  openssl x509 -req -in $n.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 2 -extfile $n.ext -out $n.pem 2>/dev/null
done
