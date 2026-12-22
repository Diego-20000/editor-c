#include <stdio.h>
#include <math.h>
#include <string.h>
#include <stdlib.h>
#include <ctype.h>
#include <limits.h>
int suma(int V[],int n){int i,s=0;for(i=0;i<n;i++)s=s+V[i];return s;}
int main(){ int M[2][3]={{1,2,3},{4,5,6}}; printf("%d %d\n",suma(M[0],3),suma(M[1],3)); }
