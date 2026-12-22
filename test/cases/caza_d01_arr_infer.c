#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int main(){ int M[][3]={1,2,3,4,5,6}; int f=sizeof(M)/sizeof(M[0]),i,j; printf("filas %d\n",f); for(i=0;i<f;i++){ for(j=0;j<3;j++) printf("%d ",M[i][j]); printf("\n"); } }
