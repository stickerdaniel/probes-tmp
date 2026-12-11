#include <windows.h>
#include <tlhelp32.h>
#include <dbghelp.h>
#include <psapi.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>
int main(int argc,char** argv){
 if(argc!=2)return 2;DWORD pid=strtoul(argv[1],nullptr,10);HANDLE p=OpenProcess(PROCESS_QUERY_INFORMATION|PROCESS_VM_READ,FALSE,pid);WCHAR path[MAX_PATH]={};DWORD n=MAX_PATH;
 if(!p||!QueryFullProcessImageNameW(p,0,path,&n)||!wcsrchr(path,L'\\')||_wcsicmp(wcsrchr(path,L'\\')+1,L"ownmcp-engine.exe"))return 3;
 SymSetOptions(SYMOPT_DEFERRED_LOADS|SYMOPT_FAIL_CRITICAL_ERRORS);if(!SymInitialize(p,".",TRUE))return 4;
 HANDLE ss=CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD,0);THREADENTRY32 x={sizeof(x)};if(!Thread32First(ss,&x))return 5;
 do{if(x.th32OwnerProcessID!=pid)continue;HANDLE t=OpenThread(THREAD_GET_CONTEXT|THREAD_SUSPEND_RESUME|THREAD_QUERY_INFORMATION,FALSE,x.th32ThreadID);if(!t)continue;if(SuspendThread(t)==(DWORD)-1){CloseHandle(t);continue;}
 CONTEXT c={};c.ContextFlags=CONTEXT_FULL;if(GetThreadContext(t,&c)){
 STACKFRAME64 f={};f.AddrPC.Offset=c.Rip;f.AddrStack.Offset=c.Rsp;f.AddrFrame.Offset=c.Rbp;f.AddrPC.Mode=f.AddrStack.Mode=f.AddrFrame.Mode=AddrModeFlat;
 for(int j=0;j<64 && f.AddrPC.Offset;j++){
 DWORD64 a=f.AddrPC.Offset,base=SymGetModuleBase64(p,a);char mod[MAX_PATH]="unmapped";if(base)GetModuleBaseNameA(p,(HMODULE)base,mod,MAX_PATH);printf("%lu %d %s %llx\n",x.th32ThreadID,j,mod,a-base);
 if(!StackWalk64(IMAGE_FILE_MACHINE_AMD64,p,t,&f,&c,nullptr,SymFunctionTableAccess64,SymGetModuleBase64,nullptr))break;
 }}ResumeThread(t);CloseHandle(t);
 }while(Thread32Next(ss,&x));CloseHandle(ss);SymCleanup(p);CloseHandle(p);return 0;
}
