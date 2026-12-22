#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ char *s="hola"; printf("%s %d\n",s,(int)strlen(s)); s="chau!"; printf("%s %d\n",s,(int)strlen(s)); char t[]="otro"; s=t; s[0]='O'; printf("%s %s\n",s,t); }
