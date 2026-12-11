import net from 'node:net';
const pipe=String.raw`\\.\pipe\synthetic-echo-${process.pid}`;
net.createServer(socket=>socket.on('data',data=>socket.write(data))).listen(pipe,()=>console.log('ready '+pipe));
