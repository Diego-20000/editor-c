#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ char s[5]="...."; int r=scanf("%3c",s); printf("%d %s\n",r,s); r=scanf("%2c",&s[0]); }
