#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/syscall.h>
static volatile int kind; static volatile long at, count, hits; static char match[256]; static unsigned long base, end;
void f_carrier(const char *name) { FILE *f = fopen("/proc/self/maps", "r"); char l[1024]; while (fgets(l, sizeof l, f)) if (strstr(l, name)) { unsigned long a, b; sscanf(l, "%lx-%lx", &a, &b); if (!base) base = a; end = b; } fclose(f); }
void f_arm(int k, long a, long c, const char *m) { strncpy(match, m, 255); hits = 0; at = a; count = c; kind = k; }
long f_disarm(void) { kind = 0; return hits; }
static int due(void) { long n = __sync_add_and_fetch(&hits, 1); return at > 0 && n >= at && n < at + count; }
static int ours(int fd) { char p[64], t[512]; int e = errno; snprintf(p, 64, "/proc/self/fd/%d", fd); ssize_t n = syscall(SYS_readlink, p, t, 511); errno = e; if (n <= 0) return 0; t[n] = 0; size_t m = strlen(match); return n >= (ssize_t)m && !strcmp(t + n - m, match); }
static int inside(void *r) { return base && (unsigned long)r >= base && (unsigned long)r < end; }
ssize_t pread64(int fd, void *b, size_t n, off_t o) { if (kind == 1 && ours(fd) && due()) { errno = EIO; return -1; } return syscall(SYS_pread64, fd, b, n, o); }
ssize_t pwrite64(int fd, const void *b, size_t n, off_t o) { if (kind == 3 && ours(fd) && due()) { errno = ENOSPC; return -1; } return syscall(SYS_pwrite64, fd, b, n, o); }
void *__libc_malloc(size_t); void *__libc_realloc(void *, size_t);
void *malloc(size_t n) { if (kind == 2 && inside(__builtin_return_address(0)) && due()) { errno = ENOMEM; return 0; } return __libc_malloc(n); }
void *realloc(void *p, size_t n) { if (kind == 2 && inside(__builtin_return_address(0)) && due()) { errno = ENOMEM; return 0; } return __libc_realloc(p, n); }
