#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ int c[2][3][4]; printf("%d %d %d %d\n",(int)sizeof(c),(int)sizeof(c[0]),(int)sizeof(c[0][0]),(int)sizeof(c[0][0][0])); }
