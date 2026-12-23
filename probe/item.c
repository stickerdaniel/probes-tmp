#include <CoreFoundation/CoreFoundation.h>
#include <Security/Security.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

#ifndef BUILD
#define BUILD "N"
#endif

static const char marker[] = "ownmcp-probe-build:" BUILD;
static const char *account = "mirror/a/g1";
static const char *secret = "00112233445566778899aabbccddeeff102132435465768798a9bacbdcedfe0f";

static double now(void) {
  struct timespec at;
  clock_gettime(CLOCK_MONOTONIC, &at);
  return at.tv_sec * 1000.0 + at.tv_nsec / 1e6;
}

static void say(const char *step, OSStatus status, const char *note, double started) {
  printf("{\"build\":\"%s\",\"step\":\"%s\",\"status\":%d,\"note\":\"%s\",\"ms\":%.1f}\n", marker + 19, step, (int)status, note, now() - started);
  fflush(stdout);
}

static OSStatus create(const char *service, int any) {
  SecAccessRef access = NULL;
  CFStringRef label = CFStringCreateWithCString(NULL, service, kCFStringEncodingUTF8);
  OSStatus status = SecAccessCreate(label, NULL, &access);
  if (status != 0) return status;
  if (any) {
    CFArrayRef acls = SecAccessCopyMatchingACLList(access, kSecACLAuthorizationDecrypt);
    for (CFIndex i = 0; acls != NULL && i < CFArrayGetCount(acls); i++) {
      SecACLRef acl = (SecACLRef)CFArrayGetValueAtIndex(acls, i);
      CFArrayRef apps = NULL;
      CFStringRef description = NULL;
      SecKeychainPromptSelector prompt = 0;
      status = SecACLCopyContents(acl, &apps, &description, &prompt);
      if (status != 0) return status;
      status = SecACLSetContents(acl, NULL, description, prompt);
      if (status != 0) return status;
    }
  }
  SecKeychainAttribute attributes[] = {
    {kSecServiceItemAttr, (UInt32)strlen(service), (void *)service},
    {kSecAccountItemAttr, (UInt32)strlen(account), (void *)account},
    {kSecLabelItemAttr, (UInt32)strlen(service), (void *)service},
  };
  SecKeychainAttributeList list = {3, attributes};
  return SecKeychainItemCreateFromContent(kSecGenericPasswordItemClass, &list, (UInt32)strlen(secret), secret, NULL, access, NULL);
}

static OSStatus dataProtection(const char *service) {
  CFStringRef name = CFStringCreateWithCString(NULL, service, kCFStringEncodingUTF8);
  CFDataRef data = CFDataCreate(NULL, (const UInt8 *)secret, (CFIndex)strlen(secret));
  const void *keys[] = {kSecClass, kSecAttrService, kSecAttrAccount, kSecValueData, kSecUseDataProtectionKeychain, kSecAttrAccessible};
  const void *values[] = {kSecClassGenericPassword, name, CFSTR("mirror/a/g1"), data, kCFBooleanTrue, kSecAttrAccessibleAfterFirstUnlock};
  CFDictionaryRef query = CFDictionaryCreate(NULL, keys, values, 6, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
  return SecItemAdd(query, NULL);
}

int main(int count, char **words) {
  if (count < 3) return 2;
  const char *command = words[1], *service = words[2];
  double started = now();
  if (strcmp(command, "read-ui") != 0) SecKeychainSetUserInteractionAllowed(false);
  if (strcmp(command, "create") == 0 || strcmp(command, "create-any") == 0) {
    OSStatus status = create(service, strcmp(command, "create-any") == 0);
    say(command, status, "", started);
    return status != 0;
  }
  if (strcmp(command, "read") == 0 || strcmp(command, "read-ui") == 0) {
    UInt32 length = 0;
    void *data = NULL;
    OSStatus status = SecKeychainFindGenericPassword(NULL, (UInt32)strlen(service), service, (UInt32)strlen(account), account, &length, &data, NULL);
    int same = status == 0 && length == strlen(secret) && memcmp(data, secret, length) == 0;
    say(command, status, status == 0 ? (same ? "key matches" : "key differs") : "no key", started);
    return status != 0;
  }
  if (strcmp(command, "delete") == 0) {
    SecKeychainItemRef item = NULL;
    OSStatus status = SecKeychainFindGenericPassword(NULL, (UInt32)strlen(service), service, (UInt32)strlen(account), account, NULL, NULL, &item);
    if (status == 0) status = SecKeychainItemDelete(item);
    say(command, status, "", started);
    return status != 0;
  }
  if (strcmp(command, "lock-state") == 0) {
    SecKeychainStatus state = 0;
    OSStatus status = SecKeychainGetStatus(NULL, &state);
    say(command, status, (state & kSecUnlockStateStatus) != 0 ? "unlocked" : "locked", started);
    return status != 0;
  }
  if (strcmp(command, "data-protection") == 0) {
    OSStatus status = dataProtection(service);
    say(command, status, "", started);
    return status != 0;
  }
  return 2;
}
