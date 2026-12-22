#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
void f(char *s){ s="nuevo"; printf("%s\n",s);} int main(){ char a[]="viejo"; f(a); printf("%s\n",a); }
