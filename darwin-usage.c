#include <libproc.h>
#include <mach/mach_time.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/resource.h>
int main(int argc,char **argv) {
 if(argc!=2)return 2;
 struct rusage_info_v2 r;
 if(proc_pid_rusage(atoi(argv[1]),RUSAGE_INFO_V2,(rusage_info_t *)&r)) {perror("proc_pid_rusage");return 1;}
 mach_timebase_info_data_t t; mach_timebase_info(&t);
 printf("{\"cpu_ns\":%.0f,\"interrupt\":%llu,\"pkg_idle\":%llu,\"rss\":%llu,\"physical\":%llu,\"pageins\":%llu,\"read_bytes\":%llu,\"timebase\":[%u,%u]}\n",(double)(r.ri_user_time+r.ri_system_time)*t.numer/t.denom,r.ri_interrupt_wkups,r.ri_pkg_idle_wkups,r.ri_resident_size,r.ri_phys_footprint,r.ri_pageins,r.ri_diskio_bytesread,t.numer,t.denom);
}
