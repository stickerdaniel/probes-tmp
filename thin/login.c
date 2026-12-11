#define _GNU_SOURCE
#include <systemd/sd-bus.h>
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#define FN(x) __typeof__(&x) f_##x=dlsym(lib,#x); if (!f_##x) { snprintf(out,n,"the library of the login manager is unavailable (%s)",dlerror()); dlclose(lib); return 0; }
int login_path(char *out, size_t n) {
  const char *addr="unix:path=/run/dbus/system_bus_socket";
  const char *dest="org.freedesktop.login1";
  void *lib=dlopen("libsystemd.so.0",RTLD_NOW|RTLD_LOCAL);
  if (!lib) {snprintf(out,n,"the library of the login manager is unavailable (%s)",dlerror());return 0;}
  FN(sd_bus_new); FN(sd_bus_set_address); FN(sd_bus_set_bus_client); FN(sd_bus_set_method_call_timeout); FN(sd_bus_start); FN(sd_bus_call_method); FN(sd_bus_get_property_string); FN(sd_bus_message_read); FN(sd_bus_message_unref); FN(sd_bus_error_free); FN(sd_bus_flush_close_unref);
  sd_bus *bus=NULL; sd_bus_message *msg=NULL; sd_bus_error err=SD_BUS_ERROR_NULL; char *path=NULL; const char *object=NULL; char step[128]; int ok=0;
  int r=f_sd_bus_new(&bus);
  if(r<0) {snprintf(out,n,"the system bus is unavailable (%s)",strerrorname_np(-r));goto end;}
  if ((r=f_sd_bus_set_address(bus,addr))<0 || (r=f_sd_bus_set_bus_client(bus,1))<0 || (r=f_sd_bus_set_method_call_timeout(bus,2000000))<0 || (r=f_sd_bus_start(bus))<0) {snprintf(out,n,"the system bus at %s is unavailable (%s)",addr,strerrorname_np(-r));goto end;}
  snprintf(step,sizeof(step),"GetUser(%u)",getuid());
  r=f_sd_bus_call_method(bus,dest,"/org/freedesktop/login1","org.freedesktop.login1.Manager","GetUser",&err,&msg,"u",getuid());
  if(r<0)goto bad;
  snprintf(step,sizeof(step),"reading the reply of GetUser(%u)",getuid());
  r=f_sd_bus_message_read(msg,"o",&object); if(r<=0)goto bad;
  snprintf(step,sizeof(step),"reading the RuntimePath of user %u",getuid());
  r=f_sd_bus_get_property_string(bus,dest,object,"org.freedesktop.login1.User","RuntimePath",&err,&path);if(r<0)goto bad;
  if(strlen(path)>=n){snprintf(out,n,"the runtime path is too long");goto end;}
  strcpy(out,path);ok=1;goto end;
bad:
  if(err.name)snprintf(out,n,"%s failed with %s (%s)",step,err.name,err.message?err.message:"no message");else snprintf(out,n,"%s failed with %s",step,strerrorname_np(-r));
end:
  free(path);f_sd_bus_message_unref(msg);f_sd_bus_error_free(&err);f_sd_bus_flush_close_unref(bus);dlclose(lib);return ok;
}
