#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
void f(){printf("f\n");} void g(){printf("g\n");}
int main(){ int n=3; n>2?f():g(); }
