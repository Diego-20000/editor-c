#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
#define N 5
int main(){ printf("%d\n",N);
#undef N
#define N 10
 printf("%d\n",N); }
