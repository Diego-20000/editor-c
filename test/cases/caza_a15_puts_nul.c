#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ puts("ab\0cd"); printf("%s|%c\n","xy\0z",'q'); }
