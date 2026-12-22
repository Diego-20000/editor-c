#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ int a,n; scanf("%d%n",&a,&n); printf("%d %d\n",a,n); scanf(" %*d %n",&n); printf("%d\n",n);}
